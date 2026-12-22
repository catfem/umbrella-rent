import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../../lib/server.ts';
import { buzz, useAction, useLang, useSession } from '../../lib/session.tsx';
import { Icon } from '../../ui/art.tsx';
import { Btn, Page, Problem, T, Wait } from '../../ui/kit.tsx';
import { StudentNo } from '../../ui/StudentNo.tsx';
import { brand } from '../../ui/theme.ts';

export default function LinkCard() {
  const { t } = useLang();
  const { me, setMe } = useSession();
  const { code } = useLocalSearchParams<{ code: string }>();
  const [done, setDone] = useState(false);
  const act = useAction();
  const close = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };
  return (
    <Page title={done ? t('學生證綁好了', 'Your card is linked') : t('綁定學生證', 'Link your student card')} onClose={close}>
      <Problem text={act.error} />
      {done ? (
        <><View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: brand.go, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={64} color="#fff" /></View><T size={18}>{t('看看站點螢幕，可以直接選傘了。下次嗶一下就能借。', 'Look at the station screen: you can choose an umbrella now. Next time, just tap.')}</T><Btn label={t('好', 'Done')} onPress={close} /></>
      ) : me === undefined ? <Wait />
        : !me ? <><T size={18}>{t('登入學校帳號，把剛剛嗶的那張卡綁到你名下。', 'Sign in with your school account to link the card you just tapped.')}</T><Btn label={t('登入', 'Sign in')} onPress={() => router.push('/login')} /></>
        : me.needsStudentNo ? <StudentNo />
        : (
          <>
            <T size={18}>{t(`把剛剛嗶的卡綁到 ${me.name}（${me.studentNo}）？`, `Link the card you just tapped to ${me.name} (${me.studentNo})?`)}</T>
            {me.cards.length > 0 && <T kind="small">{t('你之前綁過一張卡，換成這張之後，舊的就不能用了。', 'You already have a card. This one replaces it, and the old one stops working.')}</T>}
            <Btn icon="card" busy={act.busy} label={t('綁定這張卡', 'Link this card')} onPress={() => void act.run(async () => { setMe((await api.linkCard(code)).me); setDone(true); buzz('good'); })} />
            <Btn kind="quiet" label={t('這不是我的卡', "That's not my card")} onPress={close} />
          </>
        )}
    </Page>
  );
}
