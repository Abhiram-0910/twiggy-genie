'use client';

import { useTheDesk } from '@/components/frame/DeskProvider';
import { Frame } from '@/components/frame/Frame';
import { useGate } from '@/components/frame/use-gate';
import { useFriend } from '@/components/lib/use-friend';
import { refusalWords } from '@/components/lib/refusal-words';
import { LoginEnded, Notice } from '@/components/order/Notices';
import { Button } from '@/components/parts/Button';
import { Wait } from '@/components/parts/Wait';
import { FriendMenu, GroupOver, JoinGroup } from './FriendSide';
import { HostGroup, StartGroup } from './HostGroup';

const Waiting = ({ children }: { children?: React.ReactNode }) => (
  <Frame label="Group" turns="list" stage={<section className="view page"><h1 className="big">Order together</h1>{children ?? <Wait label="One moment" slowText="Still loading the group, one moment." />}</section>} sheet={<div className="part" />} />
);

/** Two people use this address: the host who opens a group, and a friend who comes with a link. */
export function GroupPage() {
  const desk = useTheDesk();
  const friend = useFriend();
  const gate = useGate('Order together');
  if (!friend.ready) return <Waiting />;
  if (friend.isFriend) {
    if (friend.ended) return <GroupOver why={friend.ended} />;
    if (friend.group) return <FriendMenu friend={friend} />;
    if (friend.invite) return <JoinGroup friend={friend} />;
    return <Waiting>{friend.refusal && <Notice title="The group did not open" alert><p>{refusalWords(friend.refusal)}</p><div className="actions"><Button className="firm" onClick={() => window.location.reload()}>Try again</Button></div></Notice>}</Waiting>;
  }
  if (gate) return gate;
  const problem = desk.account.problem ?? desk.cart.problem ?? desk.group.problem;
  if (problem) {
    return <Waiting>{problem.code === 'UNAUTHENTICATED' ? <LoginEnded /> : <Notice title="I cannot reach the server" alert><p>{refusalWords(problem)}</p><div className="actions"><Button className="firm" onClick={() => { void desk.account.load(); void desk.cart.load(); void desk.group.load(); }}>Try again</Button></div></Notice>}</Waiting>;
  }
  if (!desk.group.loaded || !desk.cart.cart) return <Waiting />;
  return desk.group.group ? <HostGroup open={desk.group.group} /> : <StartGroup />;
}
