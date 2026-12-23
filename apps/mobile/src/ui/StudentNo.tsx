import { useState } from 'react';
import { api } from '../lib/server.ts';
import { buzz, useAction, useLang, useSession } from '../lib/session.tsx';
import { Btn, Card, Field, Problem, T } from './kit.tsx';

/** Google tells us who you are but only half of your student number, so we ask once and check it fits. */
export function StudentNo() {
  const { t } = useLang();
  const { setMe } = useSession();
  const [no, setNo] = useState('');
  const act = useAction();
  return (
    <Card>
      <T kind="head">{t('你的學號是？', "What's your student number?")}</T>
      <T>{t('只問這一次，用來和學校名單對應。', 'We ask once, to match you to the school list.')}</T>
      <Field label={t('學號（8 位數字）', 'Student number (8 digits)')} value={no} onChangeText={setNo} keyboardType="number-pad" maxLength={12} />
      <Problem text={act.error} />
      <Btn busy={act.busy} disabled={no.length < 6} label={t('確認', 'Confirm')} onPress={() => void act.run(async () => { setMe((await api.setStudentNo(no)).me); buzz('good'); })} />
    </Card>
  );
}
