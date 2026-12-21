import { Link } from 'react-router-dom';
import { Prose } from './SiteChrome';

export function NotFound() {
  return (
    <Prose title="404 · Page not found">
      <p>This address doesn’t lead to a page. Pick a game or get help finding your way.</p>
      <div className="row">
        <Link className="btn primary" to="/try">
          Free Arcade
        </Link>
        <Link to="/contact">Support</Link>
      </div>
    </Prose>
  );
}
