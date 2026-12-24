import { DAY, dueDate, HOUR, MINUTE } from '@ckasa/core';
import type { Engine } from './engine/engine.ts';
import { seedModels } from './seed.ts';

const NAMES = ['陳柏翰', '林冠宇', '黃宥翔', '張家豪', '李承恩', '王品睿', '吳宗翰', '劉子睿', '蔡明軒', '楊凱文', '許哲瑋', '鄭宇辰', '謝承翰', '洪偉哲', '郭彥廷', '邱冠霖', '曾柏勳', '廖俊宏', '賴以恩', '徐子翔', '周彥均', '葉書豪', '蘇品翰', '莊智凱'];

export interface DemoWorld {
  stations: { code: string; secret: string; held: boolean[] }[];
  /** Card UIDs for the simulator. The first belongs to the demo student, the last is nobody's yet. */
  cards: { uid: string; name: string }[];
}

/** Invented students, three stations and two weeks of history, for trying the system without hardware. */
export function seedDemo(e: Engine, random: () => number = Math.random): DemoWorld {
  seedModels(e);
  const { db, now } = e.ctx;
  const t = now();
  e.users.importRoster(
    NAMES.map((name, i) => ({
      studentNo: `11${3 + (i % 3)}0${String(1001 + i * 37)}`, name, className: `${3 - (i % 3)}${String(1 + (i * 5) % 28).padStart(2, '0')}`, seat: (i * 7) % 35 + 1, email: null,
      card: i < 6 ? `04A1B2${(0xc0 + i).toString(16).toUpperCase()}` : null,
    })), 'seed', { markLeavers: false });
  const people = db.all<{ id: string; name: string }>('SELECT id, name FROM users ORDER BY rowid');
  db.run("INSERT INTO users (id, name, email, role, created_at) VALUES ('u_demo_admin', '學務處', 'office@gl.ck.tp.edu.tw', 'admin', ?)", t);
  e.users.setPin(people[0]!.id, '246813');

  const places = [
    { code: 'CK1', nameZh: '紅樓', nameEn: 'Red House', locationZh: '紅樓一樓川堂', locationEn: 'Red House, ground floor hall', capacity: 16, upper: 8 },
    { code: 'CK2', nameZh: '校門口', nameEn: 'Main Gate', locationZh: '南海路校門警衛室旁', locationEn: 'Nanhai Road gate, by the guard room', capacity: 16, upper: 8 },
    { code: 'CK3', nameZh: '圖書館', nameEn: 'Library', locationZh: '圖書館入口', locationEn: 'Library entrance', capacity: 8, upper: 0 },
  ];
  // b: basic, s: storm, which is too long for the upper layer
  const fill = ['bb.bbb.b s.sb.s..', 'b..b..b. .s..s...', 'bbbs.bs.'].map((f) => [...f.replace(' ', '')]);
  const world: DemoWorld = { stations: [], cards: [] };
  places.forEach((p, si) => {
    const { secret } = e.stations.create({ ...p, sort: si }, null);
    fill[si]!.forEach((m, i) => {
      if (m === '.') return;
      e.rentals.hung(p.code, i + 1, t - Math.round(1 + random() * 20) * HOUR, null);
      if (m === 's') e.fleet.setSlotModel(p.code, i + 1, 'storm', null);
    });
    e.fleet.accept(p.code, null, null);
    world.stations.push({ code: p.code, secret, held: fill[si]!.map((m) => m !== '.') });
  });

  // Two weeks of loans, heavier on wet afternoons
  let r = 0;
  for (let d = 13; d >= 1; d--) {
    const wet = [0.4, 1, 0.3, 0.8, 0.5, 0.15, 0.1][d % 7]!;
    for (let i = 0; i < Math.round(3 + wet * 22 * (0.7 + random() * 0.6)); i++) {
      const who = people[1 + ((r * 5 + i) % (people.length - 1))]!;
      const midnight = Math.floor((t - d * DAY + 8 * HOUR) / DAY) * DAY - 8 * HOUR;
      const out = midnight + [7, 12, 12, 16, 16, 16, 17][Math.floor(random() * 7)]! * HOUR + Math.round(random() * 55) * MINUTE;
      const back = out + 30 * MINUTE + Math.round(random() * 18) * HOUR;
      const model = r % 4 === 0 ? 'storm' : 'basic';
      const price = model === 'storm' ? 5 : 0;
      db.run(`INSERT INTO rentals (id, user_id, model_id, status, source, from_station, from_slot, to_station, to_slot, price, created_at, picked_up_at, due_at, returned_at)
              VALUES (?, ?, ?, 'returned', ?, ?, 1, ?, 1, ?, ?, ?, ?, ?)`, `r_seed_${r}`, who.id, model, r % 3 === 0 ? 'app' : 'card',
        places[r % 3]!.code, places[(r + 1) % 3]!.code, price, out, out, dueDate(out, 1, 17, e.ctx.calendar()), Math.min(back, t - HOUR));
      r++;
    }
  }
  // Umbrellas that are out right now, one of them late
  const cal = [{ who: 7, hrs: 3 }, { who: 9, hrs: 1 }, { who: 12, hrs: 5 }, { who: 15, hrs: 122 }];
  cal.forEach((c, i) => {
    const id = `r_seed_out_${i}`;
    const start = t - c.hrs * HOUR;
    const model = i === 1 ? 'storm' : 'basic';
    db.run(`INSERT INTO rentals (id, user_id, model_id, status, source, from_station, from_slot, price, created_at, due_at)
            VALUES (?, ?, ?, 'cancelled', 'card', 'CK1', ?, ?, ?, ?)`, id, people[c.who]!.id, model, [3, 7, 10, 13][i]!, model === 'storm' ? 5 : 0, start, dueDate(start, 1, 17, e.ctx.calendar()));
    e.rentals.pickedUp(id, start);
  });
  world.cards = [
    ...people.slice(0, 3).map((p, i) => ({ uid: `04A1B2${(0xc0 + i).toString(16).toUpperCase()}`, name: p.name })),
    { uid: '04DEAD01', name: '尚未綁定的學生證' },
  ];
  return world;
}
