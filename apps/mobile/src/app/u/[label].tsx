import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ApiError, REPORT_KINDS, reportText, type ReportKind } from '@ckasa/core';
import { api } from '../../lib/server.ts';
import { buzz, useAction, useLang, useSession } from '../../lib/session.tsx';
import { Btn, Card, Chips, Field, Page, Problem, T } from '../../ui/kit.tsx';

/** What the sticker on an umbrella's handle opens. */
export default function Report() {
  const { t, lang, pick } = useLang();
  const { me, status } = useSession();
  const { label } = useLocalSearchParams<{ label: string }>();
  const [modelId, setModelId] = useState<string | null>(null);
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const act = useAction();
  const close = () => { if (router.canGoBack()) router.back(); else router.replace('/'); };
  useEffect(() => { api.umbrella(label).then((u) => setModelId(u.modelId)).catch((e: unknown) => act.setCode(e instanceof ApiError ? e.code : 'internal')); }, [label]);
  const m = status?.models.find((x) => x.id === modelId);
  return (
    <Page title={sent ? t('收到，謝謝你', 'Thank you') : t(`傘 ${label}`, `Umbrella ${label}`)} onClose={close}>
      {m && !sent && <T size={18}>{pick(m)}</T>}
      <Problem text={act.error} />
      {sent ? <><T size={18}>{t('我們會把它收下來修好。', "We'll take it out and fix it.")}</T><Btn label={t('好', 'Done')} onPress={close} /></> : modelId && (
        <>
          <T>{t('撿到這把傘？推進任何一站的空格就好，不用登入。', 'Found it? Push it into a free slot at any station. No need to sign in.')}</T>
          {!me ? <><T>{t('傘壞了？登入後可以回報。', 'Is it broken? Sign in to report it.')}</T><Btn label={t('登入', 'Sign in')} onPress={() => router.push('/login')} /></> : (
            <Card>
              <T kind="head">{t('哪裡壞了？', "What's wrong with it?")}</T>
              <Chips items={REPORT_KINDS.map((id) => ({ id, label: reportText(id, lang) }))} on={kind} pick={setKind} />
              <Field label={t('補充說明（可不填）', 'Anything to add (optional)')} value={note} onChangeText={setNote} multiline maxLength={500} />
              <Btn busy={act.busy} disabled={!kind} label={t('送出', 'Send')} onPress={() => void act.run(async () => { await api.report(label, kind!, note); setSent(true); buzz('good'); })} />
            </Card>
          )}
        </>
      )}
    </Page>
  );
}
