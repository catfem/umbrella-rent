import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { atTaipei, HOUR } from '@ckasa/core';
import { expect, it } from 'vitest';
import { MIGRATIONS } from '../src/db.ts';
import { openDb } from '../src/db-node.ts';
import { Engine } from '../src/engine/engine.ts';

/** A school that has been running with tags on its umbrellas updates in the middle of the day. */
it('carries on from a database with tagged umbrellas', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'ckasa-')), 'ckasa.db');
  const old = new DatabaseSync(path);
  const t = atTaipei('2026-12-22', 12);
  old.exec('PRAGMA foreign_keys = ON; CREATE TABLE schema_version (v INTEGER NOT NULL); INSERT INTO schema_version VALUES (2);');
  old.exec(MIGRATIONS[0]!);
  old.exec(MIGRATIONS[1]!);
  old.exec(`
    INSERT INTO models VALUES ('basic','基本款','Basic','','','#1f6f78',0,3,120,0,1,0,1), ('storm','大雨款','Storm','','','#a63d2f',5,5,250,0,0,1,1), ('finder','定位款','Finder','','','#17262b',10,5,600,1,0,2,1);
    INSERT INTO stations (code, name_zh, name_en, secret_hash, qr_key, capacity) VALUES ('CK1','紅樓','Red House','x','k',8);
    INSERT INTO slots (station, no, state, unknown_tag, disabled, updated_at) VALUES ('CK1',1,'docked',NULL,0,0),('CK1',2,'docked',NULL,0,0),('CK1',3,'docked',NULL,1,0),('CK1',4,'unknown_tag','04CC',0,0),('CK1',5,'empty',NULL,0,0),('CK1',6,'docked',NULL,0,0),('CK1',7,'fault',NULL,0,0),('CK1',8,'empty',NULL,0,0);
    INSERT INTO users (id, student_no, name, created_at) VALUES ('u1','11301001','陳柏翰',0),('u2','11401002','林冠宇',0),('u3','11501003','黃宥翔',0);
    INSERT INTO umbrellas (id, label, model_id, status, station, slot, docked_at, created_at) VALUES
      ('a','A001','basic','docked','CK1',1,${t - HOUR},0),('b','S001','storm','docked','CK1',2,${t - 2 * HOUR},0),('c','A002','basic','maintenance','CK1',3,${t - HOUR},0),
      ('d','A003','basic','rented',NULL,NULL,NULL,0),('e','F001','finder','docked','CK1',6,NULL,0),('f','A004','basic','missing',NULL,NULL,NULL,0),('g','F002','finder','rented',NULL,NULL,NULL,0);
    INSERT INTO tags VALUES ('04AA','a'),('04AB','a');
    INSERT INTO rentals (id, user_id, umbrella_id, model_id, status, source, from_station, from_slot, to_station, to_slot, price, created_at, picked_up_at, due_at, returned_at) VALUES
      ('r1','u1','a','basic','returned','card','CK1',5,'CK1',1,0,1,1,2,${t - HOUR}), ('r2','u2','d','basic','active','card','CK1',5,NULL,NULL,0,${t - HOUR},${t - HOUR},${t + HOUR},NULL),
      ('r3','u3','a','basic','reserved','app','CK1',1,NULL,NULL,0,${t},NULL,${t + HOUR},NULL), ('r4','u1','g','finder','active','app','CK1',6,NULL,NULL,10,${t - HOUR},${t - HOUR},${t + HOUR},NULL);
    INSERT INTO ledger (user_id, rental_id, kind, amount, at) VALUES ('u1','r4','loan',10,${t});
    INSERT INTO reports (id, umbrella_id, user_id, kind, at, trusted) VALUES ('p1','c','u1','broken_rib',1,1),('p2','a','u2','torn',1,0),('p3','d','u2','dirty',1,1);
    INSERT INTO alerts (kind, station, umbrella_id, at) VALUES ('missing','CK1','f',1),('damage','CK1','c',1);
  `);
  old.close();

  for (const round of [1, 2]) {
    const db = openDb(path);
    expect(db.all('PRAGMA foreign_key_check'), `round ${round}`).toEqual([]);
    const e = new Engine({ db, publicUrl: '', cardKey: 'k', now: () => t });
    const [station] = e.status('').stations;
    expect(station!.slots.map((s) => `${s.state} ${s.modelId ?? ''}`.trim())).toEqual(['docked basic', 'docked storm', 'disabled basic', 'empty', 'empty', 'docked storm', 'fault', 'empty']);
    expect(station).toMatchObject({ upper: 0, available: 3 });
    expect(e.status('').models.filter((m) => m.active).map((m) => [m.id, m.long])).toEqual([['basic', false], ['storm', true]]);
    expect(db.all('SELECT id, rental_id, slot, kind FROM reports ORDER BY id')).toEqual([{ id: 'p1', rental_id: null, slot: 3, kind: 'broken_rib' }, { id: 'p3', rental_id: 'r2', slot: null, kind: 'dirty' }]);
    expect(db.all('SELECT kind, detail FROM alerts WHERE cleared_at IS NULL')).toEqual([{ kind: 'damage', detail: 'A002 ' }]);
    expect(e.users.owes('u1')).toBe(10);
    if (round === 2) {
      // The umbrella with the locator still comes back, on the terms it left with
      e.rentals.hung('CK1', 5, t, null);
      expect(e.rentals.greet(e.users.get('u1'), 'CK1', 'card')).toMatchObject({ kind: 'returned', slot: 5, receipt: { modelId: 'finder', price: 10 } });
      expect(e.rentals.slot('CK1', 5).model_id).toBe('basic');
      expect(e.rentals.reserve('u3', 'CK1', null, 'app').slot).toBe(1);
    }
    db.close();
  }
});
