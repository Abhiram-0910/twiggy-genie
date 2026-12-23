'use client';

import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { needsCity } from '@/components/frame/use-enter';
import { useFriend } from '@/components/lib/use-friend';
import { refusalWords } from '@/components/lib/refusal-words';
import { LoginEnded, Notice } from '@/components/order/Notices';
import { StartWithCity } from '@/components/order/StartWithCity';
import { Button } from '@/components/parts/Button';
import { FriendMenu, GroupOver, JoinGroup } from './FriendSide';
import { HostGroup, StartGroup } from './HostGroup';

const Waiting = ({ children }: { children?: React.ReactNode }) => (
  <Frame label="Group" stage={<section className="view page"><h1 className="big">Order together</h1>{children ?? <p className="wait" role="status">One moment</p>}</section>} sheet={<div className="part" />} />
);

/** Two people use this address: the host who opens a group, and a friend who comes with a link. */
export function GroupPage() {
  const desk = useTheDesk();
  const friend = useFriend();
  if (!friend.ready) return <Waiting />;
  if (friend.isFriend) {
    if (friend.ended) return <GroupOver why={friend.ended} />;
    if (friend.group) return <FriendMenu friend={friend} />;
    if (friend.invite) return <JoinGroup friend={friend} />;
    return <Waiting>{friend.refusal && <Notice title="The group did not open" alert><p>{refusalWords(friend.refusal)}</p><div className="actions"><Button className="firm" onClick={() => window.location.reload()}>Try again</Button></div></Notice>}</Waiting>;
  }
  if (needsCity(desk)) return <StartWithCity title="Order together" />;
  const problem = desk.account.problem ?? desk.cart.problem;
  if (problem) {
    return <Waiting>{problem.code === 'UNAUTHENTICATED' ? <LoginEnded /> : <Notice title="I cannot reach the server" alert><p>{refusalWords(problem)}</p><div className="actions"><Button className="firm" onClick={() => { void desk.account.load(); void desk.cart.load(); void desk.group.load(); }}>Try again</Button></div></Notice>}</Waiting>;
  }
  if (!desk.group.loaded || !desk.cart.cart) return <Waiting />;
  return desk.group.group ? <HostGroup open={desk.group.group} /> : <StartGroup />;
}
