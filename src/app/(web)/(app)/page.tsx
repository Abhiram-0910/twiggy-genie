import { redirect } from 'next/navigation';

/** Until the site has its own start page. The browser keeps what stands after the #. */
export default function Start() {
  redirect('/order');
}
