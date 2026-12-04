import { Logo, PixelHeart } from '../components/Logo';

interface Props {
  message: string;
  error?: string;
  onRetry?: () => void;
}

export function LoadingScreen({ message, error, onRetry }: Props) {
  return (
    <div className="screen screen--center">
      <div className="sky-decor" aria-hidden />
      <div className="loading">
        <Logo />
        <div className="loading__heart">
          <PixelHeart size={36} />
        </div>
        <p className="loading__message">{message}</p>
        {error && <p className="notice notice--error">{error}</p>}
        {onRetry && (
          <button className="btn btn--primary" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
