import { Link } from 'react-router-dom'
import mark from '../../assets/logo/footylive-mark.svg'

export default function Logo() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2.5 py-1 pr-2" aria-label="FootyLive, về trang chủ">
      <img src={mark} alt="" width={36} height={36} className="h-9 w-9" />
      <span className="text-[22px] leading-none tracking-tight text-white">
        <span className="font-extrabold">Footy</span><span className="font-medium">Live</span>
      </span>
    </Link>
  )
}
