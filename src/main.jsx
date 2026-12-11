import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft, ArrowRight, BookOpen, ChartNoAxesColumn, Check, ChevronRight, ClipboardList,
  Eye, EyeOff, FileSpreadsheet, Grid2X2, ImageOff, RotateCw, Search, Shuffle, Star, Target, Upload,
} from 'lucide-react';
import { classKey, className, classesOf, headers, normalize, orderedStudents, replaceRoster, requeue } from './model';
import './style.css';

const storageKey = 'student-recall-v1';
const initial = { students: [], queue: [], position: 0, group: '', random: false, unlearned: false };
const tabs = [['practice', '背诵', BookOpen], ['wall', '照片墙', Grid2X2], ['list', '名单', ClipboardList], ['progress', '进度', ChartNoAxesColumn]];
const top = () => window.scrollTo(0, 0);

function restore() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) ?? initial;
  } catch {
    return initial;
  }
}

function Toggle({ active, children, ...props }) {
  return <button type="button" className={`pill ${active ? 'active' : ''}`} aria-pressed={active} {...props}>{children}</button>;
}

function Photo({ url, covered = false, thumbnail = false }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return <div className={`photo ${thumbnail ? 'thumbnail' : ''}`}>
    {failed ? <div className="photo-message"><ImageOff size={thumbnail ? 22 : 30} /><span>{thumbnail ? '照片无法加载' : '照片暂时无法加载'}</span>
      {!thumbnail && <button className="pill" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}><RotateCw size={16} /> 重试</button>}
    </div> : <img key={attempt} src={url} loading={thumbnail ? 'lazy' : 'eager'} referrerPolicy="no-referrer"
      alt={thumbnail ? '' : '当前学生的学籍照片'} onError={() => setFailed(true)} hidden={covered} />}
    {covered && <div className="photo-mask"><EyeOff size={34} />照片已遮住</div>}
  </div>;
}

function ImportPanel({ hasRoster, onCancel, onCommit }) {
  const input = useRef(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [candidate, setCandidate] = useState(null);

  async function select(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setCandidate(null);
    setBusy(true);
    try {
      if (!/\.xlsx$/iu.test(file.name)) throw new Error('请选择 .xlsx 格式的 Excel 文件。');
      const { parseRoster } = await import('./roster');
      const students = parseRoster(await file.arrayBuffer().catch(() => {
        throw new Error('请选择可正常打开的 .xlsx 文件。');
      }));
      if (hasRoster) setCandidate(students);
      else onCommit(students);
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="import-panel panel">
    <div className="import-art" aria-hidden="true"><div><FileSpreadsheet size={36} strokeWidth={1.6} /></div></div>
    <h2>{hasRoster ? '更换学生名单' : '导入学生名单'}</h2>
    <p className="muted">从 Excel 名单生成背诵卡</p>
    <input ref={input} type="file" accept=".xlsx" aria-label="学生名单 Excel 文件" onChange={select} hidden />
    {error && <div className="notice error" role="alert">{error}</div>}
    {candidate && <div className="notice" role="status">新名单共 {candidate.length} 人 · {classesOf(candidate).length} 个班级<br />相同学号会保留星标和掌握状态。</div>}
    {candidate && <button className="primary wide" onClick={() => onCommit(candidate)}><Check size={18} /> 确认替换</button>}
    <button className={`${candidate ? '' : 'primary'} wide`} disabled={busy} onClick={() => input.current.click()}><Upload size={17} />{busy ? '正在校验名单…' : error || candidate ? '重新选择文件' : '选择 Excel 文件'}</button>
    {hasRoster && <button className="wide" disabled={busy} onClick={onCancel}>取消更换</button>}
    <details><summary>标准表头说明 <ChevronRight size={16} /></summary>
      <p>第 1 行按下列顺序填写表头，从第 2 行起每行一名学生。仅生源地市区和生源地县可留空。</p>
      <ol>{headers.map((label, i) => <li key={label}><span>{String.fromCharCode(65 + i)}</span>{label}</li>)}</ol>
      <p>学籍照片支持 Excel 超链接或 HTTP(S) 图片地址。</p>
    </details>
    <p className="privacy">名单和练习进度保存在此浏览器。</p>
  </section>;
}

function PracticeCard({ student, label, state, move, toggleStudent, covered }) {
  const answerArea = useRef(null);
  const [values, setValues] = useState({});
  const [results, setResults] = useState(null);
  const [revealed, setRevealed] = useState([]);
  const available = student.values.flatMap((value, i) => value ? [i] : []);
  const all = revealed.length === available.length;
  const toggleAnswers = () => {
    setRevealed(all ? [] : available);
    if (!all) requestAnimationFrame(() => answerArea.current?.scrollIntoView({ block: 'start' }));
  };
  const check = (event) => {
    event.preventDefault();
    setResults(Object.fromEntries(available.map((i) => {
      const text = normalize(values[i] ?? '');
      return [i, text ? (text === normalize(student.values[i]) ? 'right' : 'wrong') : 'empty'];
    })));
  };
  return <>
    <article className="photo-card">
      <div className="photo-frame">
        <Photo url={student.photo} covered={covered} />
        <span className="position" aria-live="polite">{state.position + 1} / {state.queue.length}</span>
        <span className="photo-class" title={className(student)}>{label}</span>
      </div>
      <button className="primary wide reveal" aria-expanded={all} onClick={toggleAnswers}>{all ? <EyeOff size={19} /> : <Eye size={19} />}{all ? '收起信息' : '点击显示信息'}</button>
    </article>
    <div className="pager">
      <button disabled={state.position === 0} onClick={() => move(-1)}><ArrowLeft size={17} /> 上一个</button>
      <button className="primary" aria-expanded={all} onClick={toggleAnswers}>{all ? '隐藏答案' : '显示答案'}</button>
      <button disabled={state.position === state.queue.length - 1} onClick={() => move(1)}>下一个 <ArrowRight size={17} /></button>
    </div>
    <section className="panel answer-panel" ref={answerArea}>
      <div className="section-title"><h2>信息填空</h2><span className="muted">{available.length} 项可作答</span></div>
      <div className="actions">
        <Toggle active={student.starred} onClick={() => toggleStudent(student, 'starred')}><Star size={17} fill={student.starred ? 'currentColor' : 'none'} />{student.starred ? '已标记' : '标记'}</Toggle>
        <button onClick={() => toggleStudent(student, 'mastered')}><Check size={17} />{student.mastered ? '撤销掌握' : '标为已掌握'}</button>
      </div>
      <form onSubmit={check} autoComplete="off">
        {headers.slice(0, -1).map((name, i) => {
          const visible = revealed.includes(i);
          return <div className="field" key={name}>
            <div className="field-top"><label htmlFor={student.values[i] ? `field-${i}` : undefined}>{name}</label>
              {student.values[i] && <button type="button" className="text-button" aria-expanded={visible} aria-label={`${name} · ${visible ? '收起' : '查看答案'}`}
                onClick={() => setRevealed((items) => visible ? items.filter((index) => index !== i) : [...items, i])}>{visible ? '收起' : '查看答案'}</button>}
            </div>
            {student.values[i] ? <input id={`field-${i}`} type="text" value={values[i] ?? ''} spellCheck={false}
              placeholder={i === 5 ? '请填班级全称' : `填写${name}`} onChange={(event) => setValues({ ...values, [i]: event.target.value })} /> : <div className="missing">未提供</div>}
            {results?.[i] && <div role="status" className={`feedback ${results[i]}`}>{({ right: '✓ 正确', wrong: '× 错误', empty: '未作答' })[results[i]]}</div>}
            {visible && <div className="standard"><span>标准答案</span> {student.values[i]}</div>}
          </div>;
        })}
        <button className="primary wide" type="submit"><Check size={18} />检查填写</button>
        {results && <p role="status" className="score">答对 {Object.values(results).filter((value) => value === 'right').length} / {available.length} 项</p>}
      </form>
    </section>
  </>;
}

function Status({ student }) {
  return <span className="statuses">
    {student.starred && <span className="star" title="已标记" aria-label="已标记"><Star size={14} fill="currentColor" /></span>}
    <span className={student.mastered ? 'learned' : 'muted'}>{student.mastered ? '已掌握' : '未掌握'}</span>
  </span>;
}

function Empty({ children, action, onClick }) {
  return <section className="panel empty"><Target size={30} /><h2>{children}</h2><button onClick={onClick} className="primary">{action}</button></section>;
}

function Progress({ students, classes, continuePractice }) {
  const mastered = students.filter((student) => student.mastered).length;
  const rate = students.length ? `${Number((100 * mastered / students.length).toFixed(1))}%` : '—';
  return <section className="progress-page">
    <div className="section-title"><h2>学习进度</h2></div>
    <div className="stats">{[['总人数', students.length], ['已掌握', mastered], ['未掌握', students.length - mastered], ['已标记', students.filter((student) => student.starred).length], ['掌握率', rate]].map(([label, value]) => <div className="panel stat" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
    <button className="primary wide" onClick={() => continuePractice()}><Target size={18} />继续背未掌握</button>
    <div className="panel group-progress"><h3>班级进度</h3>{classes.map((group) => {
      const members = students.filter((student) => classKey(student) === group.key);
      const count = members.filter((student) => student.mastered).length;
      return <div className="class-progress" key={group.key}>
        <div className="section-title"><strong>{group.name}</strong><span>{count} / {members.length}</span></div>
        <progress max={members.length || 1} value={count} aria-label={group.name} />
        {classes.length > 1 && <button className="text-button" onClick={() => continuePractice(group.key)}>继续背未掌握 <ChevronRight size={16} /></button>}
      </div>;
    })}</div>
  </section>;
}

function App() {
  const [state, setState] = useState(restore);
  const [page, setPage] = useState('practice');
  const [importing, setImporting] = useState(false);
  const [covered, setCovered] = useState(false);
  const [query, setQuery] = useState('');
  const [starOnly, setStarOnly] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const wallScroll = useRef(0);
  const hasRoster = state.students.length > 0;
  const classes = classesOf(state.students);
  const scope = state.students.filter((student) => !state.group || classKey(student) === state.group);
  const groupsInScope = classes.filter((group) => !state.group || group.key === state.group);
  const queueMembers = orderedStudents(state);
  const current = queueMembers.find((student) => student.id === state.queue[state.position]);
  const mastered = scope.filter((student) => student.mastered).length;
  const majors = [...new Set(scope.map((student) => student.values[4].trim()))];
  const subtitle = groupsInScope.length === 1 ? groupsInScope[0].name : `${majors.length === 1 ? `${majors[0]} · ` : `${majors.length} 个专业 · `}${groupsInScope.length} 个班级`;
  const labelOf = (student) => classes.find((group) => group.key === classKey(student))?.label;

  useEffect(() => {
    if (!hasRoster) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [state, hasRoster]);

  useEffect(() => {
    if (page === 'wall' && !importing) window.scrollTo(0, wallScroll.current);
    else top();
  }, [page, importing]);

  function navigate(next) {
    if (next === page && !importing) return;
    if (page === 'wall') wallScroll.current = window.scrollY;
    setImporting(false);
    setPage(next);
  }

  function filter(patch) {
    wallScroll.current = 0;
    setState((before) => requeue({ ...before, ...patch }));
    top();
  }

  function openStudent(student) {
    setState((before) => ({ ...before, position: before.queue.indexOf(student.id) }));
    setCovered(false);
    navigate('practice');
  }

  function toggleStudent(student, field) {
    setState((before) => {
      const students = before.students.map((item) => item.id === student.id ? { ...item, [field]: !item[field] } : item);
      if (field !== 'mastered' || !before.unlearned) return { ...before, students };
      const queue = before.queue.filter((id) => id !== student.id);
      return { ...before, students, queue, position: Math.max(0, Math.min(before.position, queue.length - 1)) };
    });
    if (field === 'mastered' && state.unlearned) top();
  }

  function commit(students) {
    setState((before) => replaceRoster(before, students));
    setQuery('');
    setStarOnly(false);
    setCovered(false);
    wallScroll.current = 0;
    navigate('practice');
    top();
  }

  const noQueue = <Empty action="查看全部学生" onClick={() => filter({ unlearned: false })}>当前范围已全部掌握</Empty>;
  const matching = queueMembers.filter((student) => (!starOnly || student.starred)
    && [student.id, student.values[1]].some((value) => normalize(value).includes(normalize(query))));
  const showApp = hasRoster && !importing;

  return <>
    <header className="app-header"><div className="header-inner">
      <div className="app-icon" aria-hidden="true">{hasRoster && majors.length === 1 ? ({ 计算机科学与技术: '计' }[majors[0]] ?? majors[0].slice(0, 1)) : <BookOpen size={23} />}</div>
      <div className="brand"><h1>学生信息背诵助手</h1>{hasRoster && <p>{subtitle} · 共 {scope.length} 人</p>}</div>
      {hasRoster && <span className="mastered-chip">已掌握 <b>{mastered}</b></span>}
    </div></header>
    <main className={showApp ? 'app-content' : 'app-content onboarding'}>
      {saveError && <p className="notice error" role="alert">浏览器无法保存进度，刷新后可能丢失本次更改。</p>}
      {!showApp ? <ImportPanel hasRoster={hasRoster} onCancel={() => setImporting(false)} onCommit={commit} /> : <>
        <div className="class-filter" aria-label="班级筛选">
          <Toggle active={!state.group} onClick={() => state.group && filter({ group: '' })}>全部</Toggle>
          {classes.map((group) => <Toggle key={group.key} title={group.name} active={state.group === group.key}
            onClick={() => state.group !== group.key && filter({ group: group.key })}>{group.label}</Toggle>)}
        </div>
        {page !== 'progress' && <div className="tools">
          {page === 'practice' && <Toggle active={state.random} onClick={() => {
            setState((before) => requeue({ ...before, random: !before.random }, before.random ? current?.id : null));
            top();
          }}><Shuffle size={16} />随机</Toggle>}
          <Toggle active={state.unlearned} onClick={() => filter({ unlearned: !state.unlearned })}><Target size={16} />仅未掌握</Toggle>
          {page === 'list' && <Toggle active={starOnly} onClick={() => setStarOnly(!starOnly)}><Star size={16} />仅已标记</Toggle>}
          {page === 'practice' && current && <Toggle active={covered} aria-label={covered ? '显示照片' : '遮住照片'} title={covered ? '显示照片' : '遮住照片'}
            onClick={() => setCovered(!covered)}>{covered ? <Eye size={18} /> : <EyeOff size={18} />}</Toggle>}
        </div>}
        {page === 'practice' && (current ? <PracticeCard key={current.id} student={current} label={labelOf(current)} state={state}
          covered={covered} toggleStudent={toggleStudent} move={(delta) => {
            setState((before) => ({ ...before, position: Math.min(before.queue.length - 1, Math.max(0, before.position + delta)) }));
            top();
          }} /> : noQueue)}
        {page === 'wall' && (queueMembers.length ? <section className="wall" aria-label="照片墙">
          {queueMembers.map((student) => <button className="wall-card" key={student.id} onClick={() => openStudent(student)} aria-label={`${student.values[1]} · 打开背诵卡`}>
            <Photo url={student.photo} thumbnail />
            <span className="wall-caption"><span>{labelOf(student)}</span><Status student={student} /></span>
          </button>)}
        </section> : noQueue)}
        {page === 'list' && <section>
          <div className="section-title"><h2>学生名单</h2><button className="text-button" onClick={() => setImporting(true)}>更换名单</button></div>
          <div className="search"><Search size={18} /><input type="search" aria-label="按姓名或学号搜索" placeholder="搜索姓名或学号" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          {!queueMembers.length ? noQueue : !matching.length ? <Empty action="清除筛选" onClick={() => { setQuery(''); setStarOnly(false); }}>没有符合筛选条件的学生</Empty> : <div className="list">
            {matching.map((student) => <button className="list-row" key={student.id} onClick={() => openStudent(student)}>
              <span className="list-name"><strong>{student.values[1]}</strong><span>{student.values[0]} · {className(student)}</span></span>
              <Status student={student} /><ChevronRight size={16} />
            </button>)}
          </div>}
        </section>}
        {page === 'progress' && <Progress students={scope} classes={groupsInScope} continuePractice={(group = state.group) => {
          filter({ group, unlearned: true });
          navigate('practice');
        }} />}
      </>}
    </main>
    {showApp && <nav className="bottom-nav" aria-label="主导航"><div>
      {tabs.map(([id, text, Icon]) => <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={21} /><span>{text}</span></button>)}
    </div></nav>}
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
