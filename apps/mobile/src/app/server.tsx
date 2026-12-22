import { router } from 'expo-router';
import { useState } from 'react';
import { setServer } from '../lib/server.ts';
import { useAction, useLang, useSession } from '../lib/session.tsx';
import { Btn, Card, Field, Page, Problem, T } from '../ui/kit.tsx';

/** Only in builds that weren't made for one particular school server. */
export default function Server() {
  const { t } = useLang();
  const { server, serverChanged } = useSession();
  const [url, setUrl] = useState(server ?? '');
  const act = useAction();
  return (
    <Page title={t('連到你們學校', 'Connect to your school')} onClose={server ? () => router.back() : undefined}>
      <T>{t('輸入學校傘站系統的網址。試用時，就是執行示範系統那台電腦的位址。', "Enter the address of your school's umbrella system. To try it out, use the address of the computer running the demo.")}</T>
      <Card>
        <Field label={t('網址', 'Address')} value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="192.168.1.5:8080" />
        <Problem text={act.code === 'not_found' ? t('這個網址不是傘站系統，請再確認。', "That address isn't an umbrella system. Check it and try again.") : act.error} />
        <Btn busy={act.busy} disabled={url.trim().length < 4} label={t('連線', 'Connect')} onPress={() => void act.run(async () => { await setServer(url); serverChanged(); router.replace('/'); })} />
      </Card>
    </Page>
  );
}
