import { useState } from 'react';
import { Pencil, Trash2, Archive, ArchiveRestore, ArrowRightCircle } from 'lucide-react';
import { SCHEMAS, validate } from '../../shared/schema.js';
import { useStore } from '../store.jsx';
import { TYPE_LABEL, formatDate } from '../lib/utils.js';
import Modal from './Modal.jsx';
import { StatusSelect, Badge, Tags } from './ui.jsx';

export default function RecordDialog() {
  const { dialog, data } = useStore();
  if (!dialog) return null;
  const record = dialog.id && data[dialog.type].find((r) => r.id === dialog.id);
  if (dialog.id && !record) return null;
  const key = `${dialog.mode}-${dialog.type}-${dialog.id ?? 'new'}`;
  return dialog.mode === 'view'
    ? <RecordView key={key} type={dialog.type} record={record} />
    : <RecordForm key={key} type={dialog.type} record={record} preset={dialog.preset} />;
}

function RecordForm({ type, record, preset }) {
  const { call, toast, setDialog, confirm } = useStore();
  const [initial] = useState(() => {
    const start = validate(type, { ...preset, ...record }).value;
    start.tags = start.tags.join(', ');
    return start;
  });
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  const close = async () => {
    if (dirty && !(await confirm('Discard changes?', 'What you typed in this form has not been saved.', 'Discard'))) return;
    setDialog(null);
  };

  const submit = async (e) => {
    e?.preventDefault();
    if (saving) return;
    const check = validate(type, values);
    setErrors(check.errors);
    if (Object.keys(check.errors).length) return;
    setSaving(true);
    // When editing, send only what changed so another device's edits are not undone.
    const body = record
      ? Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== initial[k]))
      : values;
    try {
      await call(record ? 'PATCH' : 'POST', record ? `/${type}/${record.id}` : `/${type}`, body);
      toast(`${TYPE_LABEL[type]} ${record ? 'saved' : 'added'}`);
      setDialog(null);
    } catch (error) {
      toast(error.message, 'error');
      setErrors({ form: error.message });
      setSaving(false);
    }
  };

  return (
    <Modal title={`${record ? 'Edit' : 'New'} ${TYPE_LABEL[type].toLowerCase()}`} onClose={close} onSubmit={submit}
      footer={<>
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : record ? 'Save changes' : `Add ${TYPE_LABEL[type].toLowerCase()}`}</button>
      </>}>
      <div className="form-grid" onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && submit(e)}>
        {SCHEMAS[type].fields.map((f, i) => {
          const props = {
            id: `f-${f.name}`, value: values[f.name], 'aria-invalid': !!errors[f.name],
            onChange: (e) => { setValues({ ...values, [f.name]: e.target.value }); setErrors({ ...errors, [f.name]: '' }); },
          };
          return (
            <div key={f.name} className={`field ${['select', 'date'].includes(f.type) || f.name === 'module' || f.name === 'version' ? 'half' : ''}`}>
              <label htmlFor={props.id}>{f.label}{f.required && <span aria-hidden="true"> *</span>}</label>
              {f.type === 'area' ? <textarea rows={3} {...props} />
                : f.type === 'select' ? <select {...props}>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
                : <input type={f.type === 'date' ? 'date' : 'text'} autoFocus={i === 0} placeholder={f.placeholder} {...props} />}
              {errors[f.name] && <p className="error">{errors[f.name]}</p>}
            </div>
          );
        })}
      </div>
      {errors.form && <p className="error">{errors.form}</p>}
    </Modal>
  );
}

function RecordView({ type, record }) {
  const { setDialog, remove, run, data } = useStore();
  const close = () => setDialog(null);
  const task = record.taskId && data.tasks.find((t) => t.id === record.taskId);
  const skip = ['title', 'status', 'tags', 'priority', 'severity', 'category'];

  return (
    <Modal title={record.title} onClose={close}
      footer={<>
        <button className="btn danger-text" onClick={async () => { if (await remove(type, record)) close(); }}><Trash2 size={16} />Delete</button>
        <span className="spacer" />
        {type === 'tasks' && (record.status === 'Completed' || record.archived) && (
          <button className="btn" onClick={() => run('PATCH', `/tasks/${record.id}`, { archived: !record.archived }, record.archived ? 'Restored' : 'Archived')}>
            {record.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}{record.archived ? 'Restore' : 'Archive'}
          </button>
        )}
        {type === 'ideas' && !task && (
          <button className="btn" onClick={() => run('POST', `/ideas/${record.id}/convert`, {}, 'Task created from idea')}><ArrowRightCircle size={16} />Convert to task</button>
        )}
        <button className="btn primary" onClick={() => setDialog({ mode: 'form', type, id: record.id })}><Pencil size={16} />Edit</button>
      </>}>
      <div className="meta">
        {record.status && <StatusSelect type={type} record={record} />}
        <Badge value={record.severity ?? record.priority} />
        {record.category && <span className="muted">{record.category}</span>}
        <Tags list={record.tags} />
      </div>
      {task && <p><button className="link" onClick={() => setDialog({ mode: 'view', type: 'tasks', id: task.id })}>Open the task made from this idea</button></p>}
      <dl className="details">
        {SCHEMAS[type].fields.filter((f) => !skip.includes(f.name) && record[f.name]).map((f) => (
          <div key={f.name}>
            <dt>{f.label.replace(' (one per line)', '')}</dt>
            <dd>{f.type === 'date' ? formatDate(record[f.name]) : record[f.name]}</dd>
          </div>
        ))}
        <div><dt>Created</dt><dd>{formatDate(record.createdAt)}</dd></div>
        <div><dt>Last updated</dt><dd>{formatDate(record.updatedAt)}</dd></div>
      </dl>
    </Modal>
  );
}
