import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'

const api = process.env.TEST_SUPABASE_URL ?? 'http://127.0.0.1:54321'
const app = process.env.TEST_APP_URL ?? 'http://localhost:4173/career-tracker/'
const anonKey = process.env.TEST_ANON_KEY
const serviceKey = process.env.TEST_SERVICE_KEY
for (const address of [api, app]) {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(address).hostname), 'Only local test targets are allowed')
}
assert.ok(anonKey && serviceKey, 'Provide local Supabase keys through TEST_ANON_KEY and TEST_SERVICE_KEY')

const config = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const admin = createClient(api, serviceKey, config)
const owner = createClient(api, anonKey, config)
const other = createClient(api, anonKey, config)
const guest = createClient(api, anonKey, config)
const ids = []
let browser
const run = randomUUID()
const password = `Local-Test-${run}`
const record = { company: '가상 기업 푸른달', role: '가상 데이터 분석가' }

function success(response) {
  assert.ifError(response.error)
  return response.data
}

async function user(prefix) {
  const email = `${prefix}-${run}@example.com`
  const { user } = success(await admin.auth.admin.createUser({ email, password, email_confirm: true }))
  ids.push(user.id)
  return { email, id: user.id }
}

const db = (sql) => execFileSync('docker', [
  'exec', '-i', 'supabase_db_career-tracker', 'psql', '-U', 'postgres', '-d', 'postgres',
  '-v', 'ON_ERROR_STOP=1', '-At',
], { input: sql, encoding: 'utf8' })

async function login(page, email, secret = password) {
  await page.getByLabel('이메일', { exact: true }).fill(email)
  await page.getByLabel('비밀번호', { exact: true }).fill(secret)
  await page.getByRole('button', { name: '로그인', exact: true }).click()
}

try {
  assert.equal(db('select count(*) from career_private.owner').trim(), '0', 'Use a fresh disposable local database')
  const first = await user('owner')
  const second = await user('other')
  assert.match(first.id, /^[\da-f-]{36}$/)
  db(`insert into career_private.owner (user_id) values ('${first.id}');`)

  browser = await chromium.launch({
    executablePath: process.env.TEST_CHROMIUM_PATH,
    args: ['--no-sandbox'],
  })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(app)
  await login(page, first.email)
  await page.getByRole('link', { name: '＋ 지원 등록' }).click()
  await page.getByLabel('기업', { exact: true }).fill(record.company)
  await page.getByLabel('직무', { exact: true }).fill(record.role)
  await page.getByLabel('전형 결과').selectOption('탈락')
  await page.getByLabel('전체 상태').selectOption('서류 탈락')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.waitForURL('**/#/applications/*')
  const detail = page.url()
  await page.reload()
  await page.getByRole('heading', { name: '지원 상세' }).waitFor()
  assert.equal(await page.getByLabel('기업', { exact: true }).inputValue(), record.company)
  assert.equal(await page.getByLabel('전체 상태').inputValue(), '서류 탈락')
  assert.equal(await page.getByLabel('지원일').inputValue(), '')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.getByLabel('비고').fill('가상 수정 기록')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('status').filter({ hasText: '지원 기록을 저장했습니다.' }).waitFor()
  await page.reload()
  assert.equal(await page.getByLabel('비고').inputValue(), '가상 수정 기록')
  console.log('PASS owner browser login, create and edit, detail reload, unknown date, 390px layout')

  const history = page.getByRole('region', { name: '전형 이력' })
  await history.getByText('등록된 전형 이력이 없습니다.').waitFor()
  await history.getByRole('button', { name: '전형 이력 추가' }).click()
  await history.getByLabel('이력 단계').selectOption('면접')
  await history.getByLabel('이력 결과').selectOption('대기')
  await history.getByLabel('전형 메모').fill('가상 면접 일정 조율')
  await history.getByRole('button', { name: '전형 이력 저장' }).click()
  await history.getByText('전형일 미확인', { exact: true }).waitFor()
  await history.getByRole('button', { name: '전형 이력 추가' }).click()
  await history.getByLabel('전형일', { exact: true }).fill('2026-11-20')
  await history.getByLabel('이력 결과').selectOption('통과')
  await history.getByLabel('전형 메모').fill('가상 서류 통과 확인')
  await history.getByRole('button', { name: '전형 이력 저장' }).click()
  await history.getByText('가상 서류 통과 확인').waitFor()
  assert.match(await history.getByRole('listitem').first().innerText(), /가상 서류 통과 확인/)
  await history.getByRole('button', { name: '면접 전형일 미확인 전형 이력 수정' }).click()
  assert.equal(await history.getByLabel('전형 메모').inputValue(), '가상 면접 일정 조율')
  await history.getByLabel('전형일', { exact: true }).fill('2026-11-24')
  await history.getByLabel('이력 결과').selectOption('통과')
  await history.getByRole('button', { name: '전형 이력 저장' }).click()
  await history.getByText('2026-11-24', { exact: true }).waitFor()
  await page.reload()
  await history.getByText('2026-11-24', { exact: true }).waitFor()
  assert.match(await history.getByRole('listitem').first().innerText(), /면접\s+통과\s+2026-11-24/)
  assert.equal(await history.getByRole('listitem').count(), 2)
  assert.equal(await page.getByLabel('전형 단계').inputValue(), '서류')
  assert.equal(await page.getByLabel('전체 상태').inputValue(), '서류 탈락')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  console.log('PASS history add, unknown date, edit, order, reload, current status and 390px layout')

  const id = detail.split('/').at(-1)
  await page.getByRole('button', { name: '로그아웃' }).click()
  await page.getByRole('heading', { name: '로그인', exact: true }).waitFor()
  await page.reload()
  await page.getByRole('heading', { name: '로그인', exact: true }).waitFor()
  assert.equal(await page.getByLabel('기업', { exact: true }).count(), 0)
  await login(page, first.email)
  await page.getByRole('heading', { name: '지원 상세' }).waitFor()
  assert.equal(page.url(), detail)
  await page.getByRole('button', { name: '로그아웃' }).click()
  await login(page, second.email)
  await page.getByRole('heading', { name: '접근 권한이 없습니다' }).waitFor()
  assert.equal(await page.getByLabel('기업', { exact: true }).count(), 0)
  console.log('PASS detail reopens after login; logged-out and second-account browser access denied')

  success(await owner.auth.signInWithPassword({ email: first.email, password }))
  success(await other.auth.signInWithPassword({ email: second.email, password }))
  for (const request of [
    () => guest.from('applications').select(),
    () => guest.from('applications').insert({ ...record, owner_id: first.id }),
    () => guest.from('applications').update({ company: '차단 대상' }).eq('id', id),
    () => guest.from('applications').delete().eq('id', id),
  ]) assert.ok((await request()).error)

  assert.deepEqual(success(await other.from('applications').select()), [])
  assert.deepEqual(success(await other.from('applications').update({ company: '차단 대상' }).eq('id', id).select()), [])
  assert.deepEqual(success(await other.from('applications').delete().eq('id', id).select()), [])
  for (const owner_id of [undefined, first.id, second.id]) {
    const response = await other.from('applications').insert({ ...record, owner_id })
    assert.equal(response.error?.code, '42501')
  }
  assert.equal((await owner.from('applications').update({ owner_id: second.id }).eq('id', id)).error?.code, '42501')
  const row = success(await owner.from('applications').select().eq('id', id).single())
  assert.equal(row.owner_id, first.id)
  assert.equal(row.company, record.company)
  assert.equal(row.notes, '가상 수정 기록')
  assert.equal(row.applied_on, null)
  assert.equal(row.status, '서류 탈락')
  console.log('PASS Supabase API guest CRUD denied, second account cannot read/change/insert, owner cannot transfer ownership')

  const historyRows = success(await owner.from('application_history').select().eq('application_id', id))
  assert.equal(historyRows.length, 2)
  const interview = historyRows.find(entry => entry.stage === '면접')
  assert.equal(interview.stage_result, '통과')
  const values = { application_id: id, stage: '최종', stage_result: '대기' }
  for (const request of [
    () => guest.from('application_history').select(),
    () => guest.from('application_history').insert(values),
    () => guest.from('application_history').update({ notes: '차단 대상' }).eq('id', interview.id),
  ]) assert.equal((await request()).error?.code, '42501')
  assert.deepEqual(success(await other.from('application_history').select().eq('application_id', id)), [])
  assert.deepEqual(success(await other.from('application_history').update({ notes: '차단 대상' }).eq('id', interview.id).select()), [])
  assert.equal((await other.from('application_history').insert(values)).error?.code, '42501')
  const secondApplication = success(await owner.from('applications').insert({ ...record, company: '가상 기업 두번째' }).select('id').single())
  assert.equal((await owner.from('application_history').update({ application_id: secondApplication.id }).eq('id', interview.id)).error?.code, '42501')
  assert.deepEqual(success(await owner.from('application_history').select().eq('application_id', secondApplication.id)), [])
  assert.equal(success(await owner.from('application_history').select('notes').eq('id', interview.id).single()).notes, '가상 면접 일정 조율')
  console.log('PASS history RLS blocks guests and other accounts, and entries stay attached to the original application')

  assert.ok((await guest.auth.signUp({ email: `signup-${run}@example.com`, password })).error)
  assert.ok((await guest.auth.signInAnonymously()).error)
  console.log('PASS public signup and anonymous login disabled')

  const recovery = await browser.newPage()
  await recovery.goto(app)
  await recovery.getByRole('button', { name: '비밀번호를 잊으셨나요?' }).click()
  await recovery.getByLabel('이메일', { exact: true }).fill(first.email)
  await recovery.getByRole('button', { name: '재설정 메일 보내기' }).click()
  await recovery.getByRole('status').filter({ hasText: '재설정 메일을 요청했습니다' }).waitFor()
  const redirectTo = new URL('reset-password/', app).href
  const { properties } = success(await admin.auth.admin.generateLink({
    type: 'recovery', email: first.email, options: { redirectTo },
  }))
  await recovery.goto(properties.action_link)
  await recovery.getByRole('heading', { name: '새 비밀번호' }).waitFor()
  await recovery.getByLabel('새 비밀번호').fill(`${password}-changed`)
  await recovery.getByRole('button', { name: '비밀번호 저장' }).click()
  await recovery.getByRole('heading', { name: '지원 목록' }).waitFor()
  await recovery.getByRole('button', { name: '로그아웃' }).click()
  await login(recovery, first.email, `${password}-changed`)
  await recovery.getByRole('link', { name: /가상 기업 푸른달/ }).waitFor()
  console.log('PASS password reset request, local recovery link under Pages base, password change and login')

  success(await owner.auth.signInWithPassword({ email: first.email, password: `${password}-changed` }))
  const removed = success(await owner.from('applications').delete().eq('id', id).select('id'))
  assert.deepEqual(removed, [{ id }])
  assert.equal(db(`select count(*) from public.application_history where application_id = '${id}';`).trim(), '0')
  console.log('PASS owner application deletion cascades to its history')
} finally {
  await browser?.close()
  for (const id of ids) success(await admin.auth.admin.deleteUser(id))
}
