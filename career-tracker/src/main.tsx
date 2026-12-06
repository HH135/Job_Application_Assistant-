import { StrictMode, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { ApplicationHistory } from './ApplicationHistory'
import {
  emptyApplication, results, safeLink, stages, statuses, supabase,
  type Application, type ApplicationInput,
} from './data'
import './style.css'

const resetPath = `${import.meta.env.BASE_URL}reset-password/`

function Brand() {
  return <span className="brand"><span className="brand-icon" aria-hidden="true">▤</span> Career Tracker</span>
}

function Login({ client, recovery, finish }: {
  client: SupabaseClient
  recovery: boolean
  finish: () => Promise<void>
}) {
  const [reset, setReset] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    const fields = new FormData(event.currentTarget)
    const email = String(fields.get('email') ?? '').trim()
    const password = String(fields.get('password') ?? '')
    try {
      if (recovery) {
        const { error } = await client.auth.updateUser({ password })
        if (error) throw error
        await finish()
      } else if (reset) {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: new URL(resetPath, location.origin).href,
        })
        if (error) throw error
        setMessage('재설정 메일을 요청했습니다. 받은편지함을 확인하세요.')
      } else {
        const { error } = await client.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
    } catch {
      setError(recovery ? '비밀번호를 변경하지 못했습니다. 재설정 링크를 다시 요청하세요.'
        : reset ? '메일을 요청하지 못했습니다. 잠시 후 다시 시도하세요.'
        : '로그인하지 못했습니다. 이메일과 비밀번호를 확인하세요.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-layout">
    <section className="auth-card">
      <Brand />
      <h1>{recovery ? '새 비밀번호' : reset ? '비밀번호 재설정' : '로그인'}</h1>
      <p className="muted">{recovery ? '새 비밀번호를 설정하세요.' : '개인 지원 기록을 관리하세요.'}</p>
      <form onSubmit={submit} className="stack">
        {!recovery && <label>이메일<input name="email" type="email" autoComplete="email" required /></label>}
        {(!reset || recovery) && <label>{recovery ? '새 비밀번호' : '비밀번호'}
          <input name="password" type="password" autoComplete={recovery ? 'new-password' : 'current-password'}
            minLength={recovery ? 8 : undefined} required /></label>}
        {error && <p role="alert" className="error">{error}</p>}
        {message && <p role="status">{message}</p>}
        <button className="primary" disabled={busy}>{recovery ? '비밀번호 저장' : reset ? '재설정 메일 보내기' : '로그인'}</button>
      </form>
      {!recovery && <button className="text-button" onClick={() => { setReset(!reset); setError(''); setMessage('') }}>
        {reset ? '로그인으로 돌아가기' : '비밀번호를 잊으셨나요?'}
      </button>}
    </section>
  </main>
}

function ApplicationForm({ existing, save }: {
  existing?: Application
  save: (values: ApplicationInput) => Promise<void>
}) {
  const initial = existing ?? emptyApplication
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const value = (key: string) => String(data.get(key) ?? '').trim()
    if (!value('company') || !value('role')) {
      setError('기업과 직무를 입력하세요.')
      return
    }
    for (const key of ['posting_url', 'materials_url']) {
      if (value(key) && !safeLink(value(key))) {
        setError('링크는 http 또는 https 주소로 입력하세요.')
        return
      }
    }
    setError('')
    setBusy(true)
    try {
      await save({
        company: value('company'), role: value('role'), posting_title: value('posting_title'),
        source: value('source'), posting_url: value('posting_url'), materials_url: value('materials_url'),
        applied_on: value('applied_on') || null, notes: value('notes'),
        stage: value('stage') as ApplicationInput['stage'],
        stage_result: value('stage_result') as ApplicationInput['stage_result'],
        status: value('status') as ApplicationInput['status'],
      })
    } catch {
      setError('저장하지 못했습니다. 연결과 계정 권한을 확인한 뒤 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  }

  return <form onSubmit={submit} className="editor card">
    <fieldset disabled={busy}>
      <legend>공고 정보</legend>
      <div className="form-grid">
        <label>기업<input name="company" defaultValue={initial.company} maxLength={150} required /></label>
        <label>직무<input name="role" defaultValue={initial.role} maxLength={150} required /></label>
        <label>공고명<input name="posting_title" defaultValue={initial.posting_title} maxLength={200} /></label>
        <label>지원 경로<input name="source" defaultValue={initial.source} maxLength={100} /></label>
        <label>공고 링크<input name="posting_url" type="url" defaultValue={initial.posting_url} maxLength={2048} /></label>
        <label>제출자료 링크<input name="materials_url" type="url" defaultValue={initial.materials_url} maxLength={2048} /></label>
      </div>
    </fieldset>
    <fieldset disabled={busy}>
      <legend>지원 상태</legend>
      <div className="form-grid">
        <label>지원일<input name="applied_on" type="date" defaultValue={initial.applied_on ?? ''} /></label>
        <label>전형 단계<select name="stage" defaultValue={initial.stage}>{stages.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>전형 결과<select name="stage_result" defaultValue={initial.stage_result}>{results.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>전체 상태<select name="status" defaultValue={initial.status}>{statuses.map(x => <option key={x}>{x}</option>)}</select></label>
      </div>
    </fieldset>
    <label>비고<textarea name="notes" rows={4} defaultValue={initial.notes} maxLength={5000} disabled={busy} /></label>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="actions"><a href="#/">취소</a><button className="primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button></div>
  </form>
}

function Workspace({ client }: { client: SupabaseClient }) {
  const [rows, setRows] = useState<Application[] | null>(null)
  const [error, setError] = useState(false)
  const [route, setRoute] = useState(location.hash)
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const onRoute = () => setRoute(location.hash)
    window.addEventListener('hashchange', onRoute)
    return () => window.removeEventListener('hashchange', onRoute)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const { data, error } = await client.from('applications').select('*')
        .order('created_at', { ascending: false }).abortSignal(controller.signal)
      if (controller.signal.aborted) return
      if (error) setError(true)
      else setRows(data)
    }
    void load()
    return () => controller.abort()
  }, [client, reload])

  const id = /^#\/applications\/([0-9a-f-]{36})$/i.exec(route)?.[1]
  const existing = rows?.find(row => row.id === id)
  const creating = route === '#/new'

  async function save(values: ApplicationInput) {
    const table = client.from('applications')
    const query = existing ? table.update(values).eq('id', existing.id) : table.insert(values)
    const { data, error } = await query.select().single()
    if (error) throw error
    const saved = data as Application
    setRows(previous => existing
      ? previous?.map(row => row.id === saved.id ? saved : row) ?? [saved]
      : [saved, ...(previous ?? [])])
    setNotice('지원 기록을 저장했습니다.')
    location.hash = `/applications/${saved.id}`
  }

  return <main className="workspace">
    {error ? <section className="card">
      <p role="alert" className="error">지원 기록을 불러오지 못했습니다.</p>
      <button onClick={() => { setError(false); setReload(reload + 1) }}>다시 시도</button>
    </section> : !rows ? <p role="status">지원 기록을 불러오는 중…</p>
      : creating || existing ? <>
        <a className="back" href="#/" onClick={() => setNotice('')}>← 지원 목록</a>
        <h1>{existing ? '지원 상세' : '지원 등록'}</h1>
        {notice && <p className="notice" role="status">{notice}</p>}
        <ApplicationForm key={existing?.id ?? 'new'} existing={existing} save={save} />
        {existing && <ApplicationHistory key={existing.id} client={client} application={existing} />}
      </> : id ? <>
        <h1>지원 기록을 찾을 수 없습니다</h1><a href="#/">지원 목록으로</a>
      </> : <>
        <div className="page-title">
          <div><h1>지원 목록</h1><p className="muted">전체 {rows.length}건</p></div>
          <a href="#/new" className="primary" onClick={() => setNotice('')}>＋ 지원 등록</a>
        </div>
        {rows.length ? <ul className="records">
          {rows.map(row => <li key={row.id}><a className="record card" href={`#/applications/${row.id}`} onClick={() => setNotice('')}>
            <div><strong>{row.company}</strong><span>{row.role}</span></div>
            <div><span>{row.stage}</span><small>{row.applied_on ?? '지원일 미확인'}</small></div>
            <span className="badge">{row.status}</span>
          </a></li>)}
        </ul> : <section className="empty card"><h2>등록된 지원이 없습니다</h2><p className="muted">지원 등록에서 첫 기록을 추가하세요.</p></section>}
      </>}
  </main>
}

function Authorized({ client, session }: { client: SupabaseClient; session: Session }) {
  const [access, setAccess] = useState<'loading' | 'owner' | 'denied' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [logoutError, setLogoutError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function authorize() {
      const { data, error } = await client.rpc('is_tracker_owner').abortSignal(controller.signal)
      if (!controller.signal.aborted) setAccess(error ? 'error' : data === true ? 'owner' : 'denied')
    }
    void authorize()
    return () => controller.abort()
  }, [client, attempt])

  return <>
    <header className="site-header"><div>
      <a href="#/" aria-label="지원 목록"><Brand /></a>
      <button onClick={() => {
        setLogoutError(false)
        void client.auth.signOut({ scope: 'local' }).then(({ error }) => setLogoutError(Boolean(error)))
      }}>로그아웃</button>
    </div></header>
    {logoutError && <p className="workspace error" role="alert">로그아웃하지 못했습니다. 다시 시도하세요.</p>}
    {access === 'owner' ? <Workspace key={session.user.id} client={client} /> : <main className="workspace">
      {access === 'loading' ? <p role="status">계정 권한을 확인하는 중…</p>
        : access === 'denied' ? <h1>접근 권한이 없습니다</h1>
          : <><p role="alert">계정 권한을 확인하지 못했습니다.</p><button onClick={() => {
            setAccess('loading')
            setAttempt(attempt + 1)
          }}>다시 시도</button></>}
    </main>}
  </>
}

function App({ client }: { client: SupabaseClient }) {
  const [session, setSession] = useState<Session | null | undefined>()
  const [recovery, setRecovery] = useState(false)

  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [client])

  if (session === undefined) return <main className="workspace"><p role="status">로그인 상태를 확인하는 중…</p></main>
  if (recovery || !session) return <Login key={recovery ? 'recovery' : 'login'} client={client} recovery={recovery} finish={async () => {
    history.replaceState(null, '', import.meta.env.BASE_URL)
    setRecovery(false)
  }} />
  return <Authorized key={session.user.id} session={session} client={client} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {supabase ? <App client={supabase} /> : <main className="auth-layout"><section className="auth-card">
      <Brand /><h1>연결 설정이 필요합니다</h1><p>README의 안내에 따라 Supabase 공개 설정을 입력하세요.</p>
    </section></main>}
  </StrictMode>,
)
