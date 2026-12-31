import { Link } from 'react-router';
import { Button, buttonClass, Notice, useTitle } from '../components/ui.tsx';

export function NotFound() {
  useTitle('Page not found');
  return <Notice title="This page does not exist" action={<><Link to="/" className={buttonClass()}>Go to the home page</Link><Link to="/browse" className={buttonClass('outline')}>Browse items</Link></>}>The link may be old, or it has a typing mistake.</Notice>;
}

/** Shown when a page crashes. After an update, an open tab can also ask for files that no longer exist. */
export function Broken() {
  return <Notice title="This page stopped working" action={<Button onClick={() => window.location.assign('/')}>Open the home page</Button>}>Reloading usually fixes it, for example after the website was updated.</Notice>;
}
