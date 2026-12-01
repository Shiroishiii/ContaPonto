import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../context/AppContext'
import { getEmployee } from '../services/employeeService'
import { assignSchedule } from '../services/scheduleService'
import { Field, Icon } from './ui'

const dateValue = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '')
const today = (timezone) => new Intl.DateTimeFormat('en-CA', {
  timeZone: timezone || 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date())

export default function EmployeeScheduleForm({ employee }) {
  const { journeys, token, user, refreshData, closeModal, toast } = useApp()
  const todayDate = today(user?.company?.timezone)
  const [detail, setDetail] = useState(null)
  const [scheduleId, setScheduleId] = useState('')
  const [startDate, setStartDate] = useState(todayDate)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    getEmployee(employee.id, token)
      .then((result) => { if (active) setDetail(result) })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [employee.id, token])

  const assignments = useMemo(
    () => [...(detail?.scheduleAssignments || [])].sort((a, b) => new Date(b.startDate) - new Date(a.startDate)),
    [detail],
  )
  const latest = assignments[0]
  const current = assignments.find((item) => {
    const start = dateValue(item.startDate)
    const end = dateValue(item.endDate)
    return start <= todayDate && (!end || end >= todayDate)
  })

  const submit = async () => {
    if (busy) return
    if (!scheduleId) return setError('Selecione uma jornada ativa.')
    if (!startDate) return setError('Informe a data de início da jornada.')
    if (latest && startDate <= dateValue(latest.startDate)) {
      return setError('A nova atribuição deve começar depois da última data de início.')
    }

    setBusy(true)
    setError('')
    try {
      await assignSchedule(Number(scheduleId), employee.id, startDate, token)
      await refreshData()
      toast('Jornada atribuída ao funcionário')
      closeModal()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="modal-heading">
        <div>
          <h2>Gerenciar jornada</h2>
          <div className="sm" style={{ marginTop: 4 }}>{employee.n || employee.fullName}</div>
        </div>
        <button className="ib" aria-label="Fechar" disabled={busy} onClick={closeModal}><Icon n="x" /></button>
      </div>

      <div className="pn pd schedule-current">
        <div className="lb">Jornada atual</div>
        {loading ? <div className="sm" style={{ marginTop: 8 }}>Carregando atribuições…</div> : current
          ? <><b style={{ display: 'block', marginTop: 8 }}>{current.schedule?.name}</b><div className="sm">Desde {dateValue(current.startDate).split('-').reverse().join('/')}</div></>
          : <div className="sm" style={{ marginTop: 8 }}>Nenhuma jornada vigente.</div>}
      </div>

      <div className="lb" style={{ margin: '18px 0 10px' }}>Atribuir nova jornada</div>
      <div className="fg">
        <Field label="Jornada" w>
          <select className="fi" value={scheduleId} onChange={(event) => setScheduleId(event.target.value)} disabled={loading || busy}>
            <option value="">Selecione uma jornada</option>
            {journeys.filter((journey) => journey.isActive).map((journey) => <option key={journey.id} value={journey.id}>{journey.name}</option>)}
          </select>
        </Field>
        <Field label="Data de início" w>
          <input className="fi" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} disabled={loading || busy} />
        </Field>
      </div>
      {latest && <div className="sm" style={{ marginTop: 10 }}>Atribuições existentes são mantidas no histórico. A nova data deve ser posterior a {dateValue(latest.startDate).split('-').reverse().join('/')}.</div>}

      <div className="lb" style={{ margin: '18px 0 8px' }}>Histórico de jornadas</div>
      {loading ? <div className="sm">Carregando histórico…</div> : assignments.length
        ? <div className="schedule-history">{assignments.map((item) => (
          <div className="schedule-history-item" key={item.id}>
            <b>{item.schedule?.name || 'Jornada'}</b>
            <span className="sm">{dateValue(item.startDate).split('-').reverse().join('/')} – {item.endDate ? dateValue(item.endDate).split('-').reverse().join('/') : 'sem data final'}</span>
          </div>
        ))}</div>
        : <div className="sm">Ainda não há jornadas atribuídas.</div>}

      {error && <div className="er" role="alert">{error}</div>}
      <div className="row modal-actions">
        <button className="bt o" disabled={busy} onClick={closeModal}>Fechar</button>
        <button className="bt" disabled={busy || loading || !journeys.some((journey) => journey.isActive)} onClick={submit}>
          <Icon n="check" /> {busy ? 'Salvando…' : 'Atribuir jornada'}
        </button>
      </div>
    </>
  )
}
