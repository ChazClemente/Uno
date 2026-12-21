import Uno from './uno-app'
import { today } from '@/lib/uno'

export default function HomePage() {
  return <Uno initialDay={today()} />
}
