import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { results, stages, type Application } from './data'

interface HistoryEntry {
  id: string
  occurred_on: string | null
  stage: Application['stage']
  stage_result: Application['stage_result']
  notes: string
}

export function ApplicationHistory({ client, application }: { client: SupabaseClient; application: Application }) {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null)
  const [editing, setEditing] = useState<HistoryEntry | 'new' | null>(null)
  const [reload, setReload] = useState(0)
  const [loadError, setLoadError] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const dateInput = useRef<HTMLInputElement>(null)
  const existing = editing === 'new' ? null : editing

  useEffect(() => {
    if (editing) dateInput.current?.focus()
  }, [editing])

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const { data, error } = await client.from('application_history')
        .select('id, occurred_on, stage, stage_result, notes').eq('application_id', application.id)
        .order('occurred_on', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }).order('id', { ascending: false })
        .abortSignal(controller.signal).returns<HistoryEntry[]>()
      if (controller.signal.aborted) return
      if (error) setLoadError(true)
      else setEntries(data)
    }
    void load()
    return () => controller.abort()
  }, [client, application.id, reload])

  function open(entry: typeof editing) {
    setEditing(entry)
    setSaveError(false)
    setNotice('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const values = {
      occurred_on: String(fields.get('occurred_on') ?? '') || null,
      stage: fields.get('stage'),
      stage_result: fields.get('stage_result'),
      notes: String(fields.get('notes') ?? '').trim(),
    }
    setBusy(true)
    setSaveError(false)
    try {
      const table = client.from('application_history')
      const query = existing
        ? table.update(values).eq('application_id', application.id).eq('id', existing.id)
        : table.insert({ ...values, application_id: application.id })
      const { error } = await query.select('id').single()
      if (error) throw error
      setEditing(null)
      setEntries(null)
      setNotice('전형 이력을 저장했습니다.')
      setReload(value => value + 1)
    } catch {
      setSaveError(true)
    } finally {
      setBusy(false)
    }
  }

  return <section className="history card" aria-labelledby="history-heading">
    <div className="history-header">
      <h2 id="history-heading">전형 이력</h2>
      {!editing && entries && <button type="button" onClick={() => open('new')}>＋ 전형 이력 추가</button>}
    </div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {editing && <form key={existing?.id ?? 'new'} onSubmit={submit} className="history-form">
      <fieldset disabled={busy}>
        <legend>{existing ? '전형 이력 수정' : '전형 이력 추가'}</legend>
        <div className="form-grid">
          <label>전형일<input ref={dateInput} name="occurred_on" type="date" defaultValue={existing?.occurred_on ?? ''} /></label>
          <label>이력 단계<select name="stage" defaultValue={existing?.stage ?? application.stage}>
            {stages.map(stage => <option key={stage}>{stage}</option>)}
          </select></label>
          <label>이력 결과<select name="stage_result" defaultValue={existing?.stage_result ?? '미정'}>
            {results.map(result => <option key={result}>{result}</option>)}
          </select></label>
        </div>
      </fieldset>
      <label>전형 메모<textarea name="notes" rows={3} maxLength={5000} defaultValue={existing?.notes ?? ''} disabled={busy} /></label>
      {saveError && <p role="alert" className="error">전형 이력을 저장하지 못했습니다. 다시 시도하세요.</p>}
      <div className="actions">
        <button type="button" disabled={busy} onClick={() => open(null)}>취소</button>
        <button className="primary" disabled={busy}>{busy ? '저장 중…' : '전형 이력 저장'}</button>
      </div>
    </form>}
    {loadError ? <div className="history-error">
      <p role="alert" className="error">전형 이력을 불러오지 못했습니다.</p>
      <button type="button" onClick={() => { setLoadError(false); setReload(value => value + 1) }}>다시 시도</button>
    </div> : !entries ? <p role="status" className="muted">전형 이력을 불러오는 중…</p>
      : entries.length ? <ol className="history-list">
        {entries.map(entry => <li key={entry.id}>
          <div className="history-header">
            <div className="history-meta">
              <strong>{entry.stage}</strong>
              <span className="badge">{entry.stage_result}</span>
              {entry.occurred_on ? <time dateTime={entry.occurred_on}>{entry.occurred_on}</time> : <small>전형일 미확인</small>}
            </div>
            <button type="button" disabled={editing !== null} onClick={() => open(entry)}
              aria-label={`${entry.stage} ${entry.occurred_on ?? '전형일 미확인'} 전형 이력 수정`}>수정</button>
          </div>
          {entry.notes && <p className="history-notes">{entry.notes}</p>}
        </li>)}
      </ol> : <p className="muted">등록된 전형 이력이 없습니다.</p>}
  </section>
}
