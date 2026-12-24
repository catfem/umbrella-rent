import { useLang } from '@ckasa/ui';

/** Plain words for students and parents, and the address the app stores ask for. Change it if the system changes. */
export function Privacy() {
  const { t } = useLang();
  const parts: [string, string][] = [
    [t('我們記下什麼', 'What we keep'), t(
      '學號、姓名、班級、座號和學校電子郵件，來自學校名單或你的學校帳號。每次借還的時間和站點，以及費用。',
      'Your student number, name, class, seat and school email, from the school list or your school account. When and at which station you borrowed and returned, and any fees.')],
    [t('學生證', 'Your student card'), t(
      '只讀卡片的序號，而且馬上換成一串無法直接看出原號的代碼再保存。悠遊卡餘額、搭車和消費紀錄都讀不到。',
      'We read only its serial number and turn it into a code before storing it. We cannot see your EasyCard balance, trips or purchases.')],
    [t('位置', 'Where you are'), t(
      '我們不知道，也不想知道。傘上沒有任何標籤或定位器，系統只記得是誰借走的。',
      'We do not know, and do not want to. There is no tag or tracker on the umbrellas. The system only remembers who took one.')],
    [t('誰看得到', 'Who can see it'), t(
      '負責借傘的學務處人員。公開頁面只有各站還有幾把傘，看不到任何人的名字。站點螢幕只顯示遮住一個字的姓名。',
      'The Student Affairs staff who run this. The public page shows how many umbrellas each station has and nobody’s name. Station screens hide part of yours.')],
    [t('還有誰會經手', 'Who else handles it'), t(
      '用 Google 登入時，Google 會知道你登入了這個服務。開啟 App 通知時，提醒的內容會經過 Expo 和 Apple 或 Google 送到手機。',
      'If you sign in with Google, Google knows you signed in here. If you turn on notifications, their text passes through Expo and Apple or Google on its way to your phone.')],
    [t('留多久', 'How long'), t(
      '借還紀錄一年後自動刪除。離校、還清費用以後，帳號也會跟著刪除。',
      'Loan records are deleted after a year. Once you have left school and settled up, your account goes too.')],
    [t('想刪除', 'Deleting it'), t(
      '到「我的」頁面按「刪除帳號」，馬上生效。要查詢或更正資料，請找學務處。',
      'Press "Delete my account" on your page and it is gone at once. To see or correct your data, ask at the Student Affairs Office.')],
  ];
  return (
    <main className="narrow prose">
      <h1>{t('你的資料', 'Your data')}</h1>
      {parts.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}
    </main>
  );
}
