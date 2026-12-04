import { missingFirebaseEnv } from '../../firebase/app';
import { Logo } from '../components/Logo';

/** Shown when the build has no Firebase configuration. */
export function SetupScreen() {
  return (
    <div className="screen screen--center">
      <div className="sky-decor" aria-hidden />
      <div className="card card--narrow">
        <Logo small />
        <h2 className="card__title">Firebase is not configured</h2>
        <p>The game needs a Firebase project for accounts and realtime sync. These variables are missing:</p>
        <ul className="code-list">
          {missingFirebaseEnv.map((name) => (
            <li key={name}>
              <code>{name}</code>
            </li>
          ))}
        </ul>
        <p className="muted">
          Locally: copy <code>.env.example</code> to <code>.env.local</code> and fill it in. On GitHub Pages: add them
          as repository secrets. Full steps are in the README.
        </p>
      </div>
    </div>
  );
}
