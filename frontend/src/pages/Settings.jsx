import { useApp } from '../context/AppContext'
import { Icon, PageHeader } from '../components/ui'
const SECTIONS = [['company-info', 'Dados da empresa', 'brief'], ['appearance', 'Aparência', 'sun'], ['account', 'Minha conta', 'user']]
export default function Settings() {
  const { theme, setTheme, user } = useApp()
  const company = user?.company
  const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  const field = (label, value) => <div className="settings-field"><label className="lb">{label}</label><input className="fi" value={value || '—'} readOnly /></div>
  return <>
    <PageHeader title="Configurações" desc="Consulte os dados da empresa e ajuste a aparência do sistema." />
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Seções das configurações">{SECTIONS.map(([id, label, icon]) => <button key={id} className="nv" onClick={() => go(id)}><Icon n={icon} />{label}</button>)}</nav>
      <div className="settings-content">
        <section className="pn pd settings-section" id="company-info"><h2>Dados da empresa</h2><div className="sm settings-description">Informações cadastradas no sistema.</div><div className="settings-fields">{field('Razão social', company?.name)}{field('CNPJ', company?.cnpj)}{field('Fuso horário', company?.timezone)}</div><div className="sm settings-note">A edição dos dados empresariais ainda não é oferecida pela API.</div></section>
        <section className="pn pd settings-section" id="appearance"><h2>Preferências visuais</h2><div className="sm settings-description">O tema é uma preferência local deste navegador.</div><div className="settings-themes">{[['light', 'Tema claro', 'Interface clara e objetiva', '#e9e9e4'], ['dark', 'Tema escuro', 'Menor emissão de luz', '#1C2023']].map(([key, label, desc, color]) => <button key={key} className={`pn settings-theme${theme === key ? ' selected' : ''}`} onClick={() => setTheme(key)}><div className="settings-preview" style={{ background: color }} /><b>{label}</b><div className="sm">{desc}</div></button>)}</div></section>
        <section className="pn pd settings-section" id="account"><h2>Minha conta</h2><div className="sm settings-description">Dados retornados pelo usuário autenticado.</div><div className="settings-fields">{field('Nome', user?.name)}{field('E-mail', user?.email)}{field('Perfil', user?.backendRole === 'ADMIN' ? 'Administrador' : 'Funcionário')}</div><div className="sm settings-note">Nome, e-mail e senha não podem ser alterados por esta tela enquanto a API não oferecer essas operações.</div></section>
      </div>
    </div>
  </>
}
