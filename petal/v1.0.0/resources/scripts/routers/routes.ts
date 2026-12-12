import React, { lazy } from 'react';
import DashboardContainer from '@/components/server/dashboard/DashboardContainer';
import ServerConsole from '@/components/server/console/ServerConsoleContainer';
import FullConsoleContainer from '@/components/server/console/FullConsoleContainer';
import DatabasesContainer from '@/components/server/databases/DatabasesContainer';
import ScheduleContainer from '@/components/server/schedules/ScheduleContainer';
import UsersContainer from '@/components/server/users/UsersContainer';
import BackupContainer from '@/components/server/backups/BackupContainer';
import NetworkContainer from '@/components/server/network/NetworkContainer';
import StartupContainer from '@/components/server/startup/StartupContainer';
import FileManagerContainer from '@/components/server/files/FileManagerContainer';
import SettingsContainer from '@/components/server/settings/SettingsContainer';
import AccountOverviewContainer from '@/components/dashboard/account/AccountOverviewContainer';
import ActivityLogContainer from '@/components/dashboard/activity/ActivityLogContainer';
import ServerActivityLogContainer from '@/components/server/ServerActivityLogContainer';
import CodeEditorContainer from '@/components/server/files/codeEditor/CodeEditorContainer';
import AccountApiContainer from '@/components/dashboard/account/AccountApiContainer';
import AccountSSHContainer from '@/components/dashboard/ssh/AccountSSHContainer';
import AccountSecurityContainer from '@/components/dashboard/account/AccountSecurityContainer';

const FileEditContainer = lazy(() => import('@/components/server/files/FileEditContainer'));
const ScheduleEditContainer = lazy(() => import('@/components/server/schedules/ScheduleEditContainer'));
const AddonsContainer = lazy(() => import('@/components/server/addons/AddonsContainer'));
const PluginMarketplaceContainer = lazy(() => import('@/components/server/addons/PluginMarketplaceContainer'));
const ModMarketplaceContainer = lazy(() => import('@/components/server/addons/ModMarketplaceContainer'));
const ModpackDownloaderContainer = lazy(() => import('@/components/server/addons/ModpackDownloaderContainer'));
const DatapackDownloaderContainer = lazy(() => import('@/components/server/addons/DatapackDownloaderContainer'));
const FileDownloaderContainer = lazy(() => import('@/components/server/addons/FileDownloaderContainer'));
const WorldInstallerContainer = lazy(() => import('@/components/server/addons/WorldInstallerContainer'));
const MinecraftIconContainer = lazy(() => import('@/components/server/addons/MinecraftIconContainer'));
const ServerPropertiesContainer = lazy(() => import('@/components/server/addons/ServerPropertiesContainer'));
const HytaleModContainer = lazy(() => import('@/components/server/addons/HytaleModContainer'));
const HytalePrefabContainer = lazy(() => import('@/components/server/addons/HytalePrefabContainer'));
const FiveMResourceContainer = lazy(() => import('@/components/server/addons/FiveMResourceContainer'));
const FiveMArtifactContainer = lazy(() => import('@/components/server/addons/FiveMArtifactContainer'));
const DayZModContainer = lazy(() => import('@/components/server/addons/DayZModContainer'));
const RustPluginContainer = lazy(() => import('@/components/server/addons/RustPluginContainer'));
const PalworldModContainer = lazy(() => import('@/components/server/addons/PalworldModContainer'));
const VersionSwitcherContainer = lazy(() => import('@/components/server/addons/VersionSwitcherContainer'));
const EggSwitcherContainer = lazy(() => import('@/components/server/addons/EggSwitcherContainer'));
const ServerDuplicatorContainer = lazy(() => import('@/components/server/addons/ServerDuplicatorContainer'));

/*
        ██╗██╗  ░██╗░░░░░░░██╗░█████╗░██████╗░███╗░░██╗  ██╗██╗
        ██║██║  ░██║░░██╗░░██║██╔══██╗██╔══██╗████╗░██║  ██║██║
        ██║██║  ░╚██╗████╗██╔╝███████║██████╔╝██╔██╗██║  ██║██║
        ╚═╝╚═╝  ░░████╔═████║░██╔══██║██╔══██╗██║╚████║  ╚═╝╚═╝
        ██╗██╗  ░░╚██╔╝░╚██╔╝░██║░░██║██║░░██║██║░╚███║  ██╗██╗
        ╚═╝╚═╝  ░░░╚═╝░░░╚═╝░░╚═╝░░╚═╝╚═╝░░╚═╝╚═╝░░╚══╝  ╚═╝╚═╝


        Read this before doing addon modifications

        Petal Theme has already handled many panel
        modifications for you, so there's no need for 
        any changes in the "ServerRouter.tsx" file.

        To add an adodn to your theme, you just need
        to add an icon from the Heroicons font pack to
        the import statement on line 16. You can find
        the icons at https://v1.heroicons.com/. For
        instance, if you want to add "inbox-in", include
        the following in the import statement: 

        "InboxInIcon," 
        
        Your import statement might look like this example:

        import { InboxInIcon, UserIcon, EyeIcon, ... 

        After importing the desired icon, refer to the addon's
        readme file and include the required import line. 
        An example might be:

        import PluginInstallerContainer from '@/components/server/plugin/PluginInstallerContainer';

        Once you've imported the correct icon and the component,
        you simply need to follow the instructions in the addon's
        readme to add the route. Don't forget to include
        the icon in the route definition. Here's an example:

        {
            path: '/plugin-installer',
            permission: null,
            name: 'Plugin installer',
            icon: InboxInIcon,  
            component: PluginInstallerContainer,
            exact: true,
        },
*/

interface RouteDefinition {
    path: string;
    // If undefined is passed this route is still rendered into the router itself
    // but no navigation link is displayed in the sub-navigation menu.
    name: string | undefined;
    component: React.ComponentType;
    exact?: boolean;
}

interface ServerRouteDefinition extends RouteDefinition {
    permission: string | string[] | null;
    nestId?: number;
    eggId?: number;
    nestIds?: number[];
    eggIds?: number[];
}

interface Routes {
    // All of the routes available under "/account"
    account: RouteDefinition[];
    // All of the routes available under "/server/:id"
    server: ServerRouteDefinition[];
}

export default {
    account: [
        {
            path: '/',
            name: 'account',
            component: AccountOverviewContainer,
            exact: true,
        },
        {
            path: '/activity',
            name: 'account-activity',
            component: ActivityLogContainer,
        },
        {
            path: '/api-keys',
            name: 'api-keys',
            component: AccountApiContainer,
        },
        {
            path: '/ssh-keys',
            name: 'ssh-keys',
            component: AccountSSHContainer,
        },
        {
            path: '/security',
            name: 'security',
            component: AccountSecurityContainer,
        },
    ],
    server: [
        {
            path: '/',
            permission: null,
            name: 'dashboard',
            component: DashboardContainer,
            exact: true,
        },
        {
            path: '/console',
            permission: null,
            name: 'console',
            component: ServerConsole,
            exact: true,
        },
        {
            path: '/console/popup',
            permission: null,
            name: undefined,
            component: FullConsoleContainer,
        },
        {
            path: '/settings',
            permission: ['settings.*', 'file.sftp'],
            name: 'settings',
            component: SettingsContainer,
        },
        {
            path: '/activity',
            permission: 'activity.*',
            name: 'activity',
            component: ServerActivityLogContainer,
        },
        {
            path: '/files',
            permission: 'file.*',
            name: 'files',
            component: FileManagerContainer,
        },
        {
            path: '/files/:action(edit|new)',
            permission: 'file.*',
            name: undefined,
            component: FileEditContainer,
        },
        {
            path: '/files/code-editor',
            permission: 'file.*',
            name: undefined,
            component: CodeEditorContainer,
        },
        {
            path: '/addons',
            permission: 'file.create',
            name: 'plugins',
            component: AddonsContainer,
        },
        {
            path: '/addons/plugins',
            permission: 'file.create',
            name: undefined,
            component: PluginMarketplaceContainer,
            exact: true,
        },
        {
            path: '/addons/mods',
            permission: 'file.create',
            name: undefined,
            component: ModMarketplaceContainer,
            exact: true,
        },
        {
            path: '/addons/modpacks',
            permission: 'file.create',
            name: undefined,
            component: ModpackDownloaderContainer,
            exact: true,
        },
        {
            path: '/addons/datapacks',
            permission: 'file.create',
            name: undefined,
            component: DatapackDownloaderContainer,
            exact: true,
        },
        {
            path: '/addons/files',
            permission: 'file.create',
            name: undefined,
            component: FileDownloaderContainer,
            exact: true,
        },
        {
            path: '/addons/world',
            permission: 'file.create',
            name: undefined,
            component: WorldInstallerContainer,
            exact: true,
        },
        {
            path: '/addons/minecraft-icon',
            permission: 'file.create',
            name: undefined,
            component: MinecraftIconContainer,
            exact: true,
        },
        {
            path: '/addons/server-properties',
            permission: 'file.*',
            name: undefined,
            component: ServerPropertiesContainer,
            exact: true,
        },
        {
            path: '/addons/hytale-mod',
            permission: 'file.create',
            name: undefined,
            component: HytaleModContainer,
            exact: true,
        },
        {
            path: '/addons/hytale-prefab',
            permission: 'file.create',
            name: undefined,
            component: HytalePrefabContainer,
            exact: true,
        },
        {
            path: '/addons/fivem-resource',
            permission: 'file.create',
            name: undefined,
            component: FiveMResourceContainer,
            exact: true,
        },
        {
            path: '/addons/fivem-artifact',
            permission: 'file.create',
            name: undefined,
            component: FiveMArtifactContainer,
            exact: true,
        },
        {
            path: '/addons/dayz-mod',
            permission: 'file.create',
            name: undefined,
            component: DayZModContainer,
            exact: true,
        },
        {
            path: '/addons/rust-plugin',
            permission: 'file.create',
            name: undefined,
            component: RustPluginContainer,
            exact: true,
        },
        {
            path: '/addons/palworld-mod',
            permission: 'file.create',
            name: undefined,
            component: PalworldModContainer,
            exact: true,
        },
        {
            path: '/addons/version-switcher',
            permission: 'startup.*',
            name: undefined,
            component: VersionSwitcherContainer,
            exact: true,
        },
        {
            path: '/addons/egg-switcher',
            permission: 'startup.update',
            name: undefined,
            component: EggSwitcherContainer,
            exact: true,
        },
        {
            path: '/addons/server-duplicator',
            permission: null,
            name: undefined,
            component: ServerDuplicatorContainer,
            exact: true,
        },
        {
            path: '/databases',
            permission: 'database.*',
            name: 'databases',
            component: DatabasesContainer,
        },
        {
            path: '/backups',
            permission: 'backup.*',
            name: 'backups',
            component: BackupContainer,
        },
        {
            path: '/network',
            permission: 'allocation.*',
            name: 'network',
            component: NetworkContainer,
        },
        {
            path: '/schedules',
            permission: 'schedule.*',
            name: 'schedules',
            component: ScheduleContainer,
        },
        {
            path: '/schedules/:id',
            permission: 'schedule.*',
            name: undefined,
            component: ScheduleEditContainer,
        },
        {
            path: '/users',
            permission: 'user.*',
            name: 'users',
            component: UsersContainer,
        },
        {
            path: '/startup',
            permission: 'startup.*',
            name: 'startup',
            component: StartupContainer,
        },
    ],
} as Routes;
