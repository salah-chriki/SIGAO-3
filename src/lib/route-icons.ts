import {
  Building2,
  CalendarClock,
  ChartColumn,
  FileText,
  FolderKanban,
  Gavel,
  Hourglass,
  LayoutDashboard,
  MessageSquareText,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react';

/** One icon per destination, shared by the navigation, the report tabs and the breadcrumbs. Child routes come first. */
const ROUTE_ICONS: [prefix: string, icon: LucideIcon][] = [
  ['/reports/goulets', Hourglass],
  ['/reports/delais', CalendarClock],
  ['/reports', ChartColumn],
  ['/dashboard', LayoutDashboard],
  ['/users', Users],
  ['/projects-cadres', FolderKanban],
  ['/daos', Gavel],
  ['/dao', FileText],
  ['/overview', Workflow],
  ['/consultation', MessageSquareText],
  ['/admin/organisation', Building2],
];

export function routeIcon(href: string): LucideIcon | undefined {
  const path = href.split(/[?#]/)[0];
  return ROUTE_ICONS.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`))?.[1];
}
