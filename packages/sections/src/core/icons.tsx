// The curated icons a section may show (P1-19): stored by name in section props and imported
// statically. Sections render on the server, so a page carries the SVG of the icons it shows and
// no icon JavaScript. Directional ones mirror in
// Arabic (`rtl:-scale-x-100`, the sections' convention). Names are append-only: a stored name must
// keep rendering (CLAUDE.md rule 2).
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  BrushCleaning,
  Building2,
  CalendarCheck,
  ChevronRight,
  CircleCheck,
  Clock,
  Droplets,
  Flower2,
  Hammer,
  Headset,
  HeartHandshake,
  HeartPulse,
  House,
  KeyRound,
  Leaf,
  Lightbulb,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  PaintRoller,
  Phone,
  PlugZap,
  Scissors,
  Send,
  ShieldCheck,
  Smile,
  Snowflake,
  Sparkles,
  SprayCan,
  Star,
  Stethoscope,
  ThumbsUp,
  Truck,
  Users,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { IconName } from "./icon-names.ts";
import { cx } from "./ui.tsx";

const ICONS = {
  sparkles: { Icon: Sparkles, flip: false },
  "shield-check": { Icon: ShieldCheck, flip: false },
  "badge-check": { Icon: BadgeCheck, flip: false },
  award: { Icon: Award, flip: false },
  star: { Icon: Star, flip: false },
  "thumbs-up": { Icon: ThumbsUp, flip: false },
  "heart-handshake": { Icon: HeartHandshake, flip: false },
  "circle-check": { Icon: CircleCheck, flip: false },
  smile: { Icon: Smile, flip: false },
  clock: { Icon: Clock, flip: false },
  "calendar-check": { Icon: CalendarCheck, flip: false },
  headset: { Icon: Headset, flip: false },
  zap: { Icon: Zap, flip: false },
  package: { Icon: Package, flip: false },
  users: { Icon: Users, flip: false },
  wrench: { Icon: Wrench, flip: false },
  hammer: { Icon: Hammer, flip: false },
  "plug-zap": { Icon: PlugZap, flip: false },
  lightbulb: { Icon: Lightbulb, flip: false },
  "key-round": { Icon: KeyRound, flip: false },
  snowflake: { Icon: Snowflake, flip: false },
  "paint-roller": { Icon: PaintRoller, flip: false },
  "spray-can": { Icon: SprayCan, flip: false },
  "brush-cleaning": { Icon: BrushCleaning, flip: false },
  droplets: { Icon: Droplets, flip: false },
  leaf: { Icon: Leaf, flip: false },
  house: { Icon: House, flip: false },
  "building-2": { Icon: Building2, flip: false },
  stethoscope: { Icon: Stethoscope, flip: false },
  "heart-pulse": { Icon: HeartPulse, flip: false },
  scissors: { Icon: Scissors, flip: false },
  "flower-2": { Icon: Flower2, flip: false },
  phone: { Icon: Phone, flip: false },
  mail: { Icon: Mail, flip: false },
  "map-pin": { Icon: MapPin, flip: false },
  "message-circle": { Icon: MessageCircle, flip: false },
  "arrow-right": { Icon: ArrowRight, flip: true },
  "arrow-left": { Icon: ArrowLeft, flip: true },
  "chevron-right": { Icon: ChevronRight, flip: true },
  send: { Icon: Send, flip: true },
  truck: { Icon: Truck, flip: true },
} as const satisfies Record<IconName, { Icon: LucideIcon; flip: boolean }>;

/** A decorative icon (its card's heading says what it means). */
export function SectionIcon({ name, className }: { name: IconName; className?: string }) {
  const { Icon, flip } = ICONS[name];
  return (
    <Icon aria-hidden className={cx("size-6 shrink-0", flip && "rtl:-scale-x-100", className)} />
  );
}
