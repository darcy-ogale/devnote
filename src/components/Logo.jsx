import mark from '../assets/mark.png';

/** The logo mark with the "devnote" wordmark, or with the workspace's own name once it has one. */
export default function Logo({ name = 'DEVNOTE' }) {
  return (
    <span className="brand-logo">
      <img src={mark} alt="" />
      {name === 'DEVNOTE' ? <span className="wordmark" role="img" aria-label="devnote" /> : <strong>{name}</strong>}
    </span>
  );
}
