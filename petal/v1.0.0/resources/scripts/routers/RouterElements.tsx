import React from 'react';
import { ServerContext } from '@/state/server';
import routes from '@/routers/routes';
import { NavLink, Route, Switch, useRouteMatch } from 'react-router-dom';
import PermissionRoute from '@/components/elements/PermissionRoute';
import Spinner from '@/components/elements/Spinner';
import { NotFound, PremiumFeature } from '@/components/elements/ScreenBlock';
import TransitionRouter from '@/TransitionRouter';
import { useLocation } from 'react-router';
import { ApplicationStore } from '@/state';
import { useStoreState } from 'easy-peasy';
import Icon from '@/components/admin/elements/IconMap';
import Can from '@/components/elements/Can';
import { LinkCategory, LinkItem } from '@/api/admin/Link';
import { useTranslation } from 'react-i18next';
import { StarIcon } from '@heroicons/react/solid';
import {
    AdjustmentsIcon,
    CloudDownloadIcon,
    CogIcon,
    CodeIcon,
    CubeIcon,
    DatabaseIcon,
    DownloadIcon,
    GlobeIcon,
    LightningBoltIcon,
    PhotographIcon,
    PuzzleIcon,
    ServerIcon,
    ShieldCheckIcon,
    TerminalIcon,
} from '@heroicons/react/outline';
import { getServerAddons, ServerAddon } from '@/api/server/addons';
import { addonLinks } from '@/routers/addonLinks';

const addonIcons = {
    PuzzleIcon,
    AdjustmentsIcon,
    CubeIcon,
    DownloadIcon,
    TerminalIcon,
    CogIcon,
    GlobeIcon,
    ServerIcon,
    DatabaseIcon,
    CodeIcon,
    ShieldCheckIcon,
    PhotographIcon,
    CloudDownloadIcon,
    LightningBoltIcon,
};

const shouldDisplayRoute = (route: any, nestId?: number, eggId?: number): boolean => {
    const hasNestMatch = route.nestIds?.includes(nestId ?? 0) || route.nestId === nestId;
    const hasEggMatch = route.eggIds?.includes(eggId ?? 0) || route.eggId === eggId;
    const hasNoRestrictions = !route.eggIds && !route.nestIds && !route.nestId && !route.eggId;
    return hasNestMatch || hasEggMatch || hasNoRestrictions;
};

const useServerIds = () => {
    const nestId = ServerContext.useStoreState((state) => state.server.data?.nestId);
    const eggId = ServerContext.useStoreState((state) => state.server.data?.eggId);
    const tier = ServerContext.useStoreState((state) => state.server.data?.tier);

    return { nestId, eggId, tier };
};

const usePathBuilder = () => {
    const match = useRouteMatch<{ id: string }>();
    return (value: string, useUrl = false) => {
        const base = (useUrl ? match.url : match.path).replace(/\/*$/, '');
        return `${base}/${value.replace(/^\/+/, '')}`;
    };
};

const getAdjustedPath = (path: string, isDashboardDisabled: boolean) =>
    path === '/console' && isDashboardDisabled ? '/' : path;

const Link = (props: LinkItem) => {
    const { t } = useTranslation('petal/navigation');
    const { nestId, eggId, tier } = useServerIds();
    const tierVisibility = useStoreState(
        (state: ApplicationStore) => state.settings.data?.petal?.advanced?.tierVisibility ?? 'show'
    );

    const permissions = (props.permission ?? []).filter((permission) => permission && permission.trim().length > 0);
    const hasPermissions = permissions.length > 0;

    const hasNestRestrictions = Array.isArray(props.nests) && props.nests.length > 0;
    const hasEggRestrictions = Array.isArray(props.eggs) && props.eggs.length > 0;
    const hasTierRestrictions = Array.isArray(props.tier) && props.tier.length > 0;

    const nestMatches = hasNestRestrictions && typeof nestId === 'number' && props.nests?.includes(nestId) === true;
    const eggMatches = hasEggRestrictions && typeof eggId === 'number' && props.eggs?.includes(eggId) === true;
    const tierMatches =
        hasTierRestrictions && tier !== null && tier !== undefined && props.tier?.includes(tier) === true;

    const hasRestrictions = hasNestRestrictions || hasEggRestrictions || hasTierRestrictions;

    const showStar =
        hasTierRestrictions && tier !== null && tier !== undefined && !tierMatches && tierVisibility === 'show';
    const shouldHide =
        hasTierRestrictions && tier !== null && tier !== undefined && !tierMatches && tierVisibility === 'hidden';

    const buildPath = usePathBuilder();

    if (hasRestrictions && !nestMatches && !eggMatches && shouldHide) {
        return null;
    }

    const starIcon = showStar ? <StarIcon className='w-3 text-yellow-500' /> : null;

    const linkContent = (
        <>
            <div className='routers_link_icon'>
                <Icon name={props.icon} size='1.25rem' />
            </div>
            <span className='routers_link_title'>{t(props.name)}</span>
            {starIcon}
        </>
    );

    const inner = props.url.includes('http') ? (
        <div className='relative'>
            <a key={props.name} href={props.url} target='_blank' rel='noreferrer' className='routers_link'>
                {linkContent}
            </a>
        </div>
    ) : (
        <div className='relative'>
            <NavLink
                key={props.name}
                to={buildPath(props.url, true)}
                exact={props.url === '/'}
                className='routers_link'
            >
                {linkContent}
            </NavLink>
        </div>
    );

    return hasPermissions ? (
        <Can action={permissions} matchAny>
            {inner}
        </Can>
    ) : (
        inner
    );
};

interface SidebarAddonLink {
    id: string;
    path: string;
    name: string;
    icon: React.ElementType;
}

const SidebarAddon = ({ path, name, icon: IconComponent }: SidebarAddonLink) => {
    const buildPath = usePathBuilder();

    return (
        <NavLink to={buildPath(path, true)} className='routers_link' exact>
            <div className='routers_link_icon'>
                <IconComponent className='h-5 w-5' />
            </div>
            <span className='routers_link_title'>{name}</span>
        </NavLink>
    );
};

const Category = (props: LinkCategory & { addonLinks?: SidebarAddonLink[] }) => {
    const { t } = useTranslation('petal/navigation');
    const { nestId, eggId } = useServerIds();
    const permissions = (props.permission ?? []).filter((permission) => permission && permission.trim().length > 0);
    const hasPermissions = permissions.length > 0;
    const hasNestRestrictions = Array.isArray(props.nests) && props.nests.length > 0;
    const hasEggRestrictions = Array.isArray(props.eggs) && props.eggs.length > 0;
    const nestMatches = hasNestRestrictions && typeof nestId === 'number' && props.nests?.includes(nestId) === true;
    const eggMatches = hasEggRestrictions && typeof eggId === 'number' && props.eggs?.includes(eggId) === true;
    const hasRestrictions = hasNestRestrictions || hasEggRestrictions;

    if (hasRestrictions && !nestMatches && !eggMatches) {
        return null;
    }

    return hasPermissions ? (
        <Can action={permissions} matchAny>
            <div key={props.name} className='routers_category-wrapper'>
                <span className='routers_category'>{t(props.name)}</span>
                <div className='routers_links'>
                    {props.links.map((link) => (
                        <Link key={link.name} {...link} />
                    ))}
                    {props.addonLinks?.length ? (
                        <Can action={'file.create'}>
                            {props.addonLinks.map((link) => (
                                <SidebarAddon key={link.id} {...link} />
                            ))}
                        </Can>
                    ) : null}
                </div>
            </div>
        </Can>
    ) : (
        <div className='routers_category-wrapper'>
            <span className='routers_category'>{t(props.name)}</span>
            <div className='routers_links'>
                {props.links.map((link) => (
                    <Link key={link.name} {...link} />
                ))}
                {props.addonLinks?.length ? (
                    <Can action={'file.create'}>
                        {props.addonLinks.map((link) => (
                            <SidebarAddon key={link.id} {...link} />
                        ))}
                    </Can>
                ) : null}
            </div>
        </div>
    );
};

export const Navigation = () => {
    const { t } = useTranslation('petal/navigation');
    const { nestId, eggId } = useServerIds();
    const links = useStoreState((state: ApplicationStore) => state.settings.data?.petal?.links ?? {});
    const uuid = ServerContext.useStoreState((state) => state.server.data?.uuid);
    const buildPath = usePathBuilder();
    const [addons, setAddons] = React.useState<ServerAddon[]>([]);
    const [addonsLoaded, setAddonsLoaded] = React.useState(false);

    React.useEffect(() => {
        if (!uuid) return;
        let active = true;
        setAddonsLoaded(false);
        getServerAddons(uuid)
            .then((available) => {
                if (active) setAddons(available);
            })
            .catch((error) => {
                if (active) {
                    setAddons([]);
                    console.error('Failed to load enabled server addons:', error);
                }
            })
            .finally(() => {
                if (active) setAddonsLoaded(true);
            });

        return () => {
            active = false;
        };
    }, [uuid, nestId, eggId]);

    const visibleAddons = addons
        .map((addon) => {
            const link = addonLinks.find((item) => item.id === addon.id);
            const iconName = addon.settings.sidebar_icon;
            const icon = typeof iconName === 'string' && Object.prototype.hasOwnProperty.call(addonIcons, iconName)
                ? addonIcons[iconName as keyof typeof addonIcons]
                : PuzzleIcon;
            return link ? { ...link, name: addon.name, icon } : null;
        })
        .filter((addon): addon is NonNullable<typeof addon> => addon !== null);
    const hasManagementCategory = Object.values(links).some((category) => category.name === 'management');

    return (
        <React.Fragment>
            {Object.values(links).map((category, index) => (
                <Category
                    key={index}
                    {...category}
                    addonLinks={
                        addonsLoaded && category.name === 'management'
                            ? visibleAddons.filter((addon) => addon.group === 'Management')
                            : undefined
                    }
                />
            ))}
            {addonsLoaded && visibleAddons.length > 0 && (
                <Can action={'file.create'}>
                    {Array.from(
                        new Set(
                            visibleAddons
                                .filter((addon) => !(hasManagementCategory && addon.group === 'Management'))
                                .map((addon) => addon.group)
                        )
                    ).map((group) => (
                        <div key={group} className='routers_category-wrapper'>
                            <span className='routers_category'>{group}</span>
                            <div className='routers_links'>
                                {visibleAddons
                                    .filter((addon) => addon.group === group)
                                    .map((addon) => (
                                        <NavLink
                                            key={addon.id}
                                            to={buildPath(addon.path, true)}
                                            className='routers_link'
                                            exact
                                        >
                                            <div className='routers_link_icon'>
                                                <addon.icon className='h-5 w-5' />
                                            </div>
                                            <span className='routers_link_title'>{addon.name}</span>
                                        </NavLink>
                                    ))}
                            </div>
                        </div>
                    ))}
                </Can>
            )}
        </React.Fragment>
    );
};

export const ComponentLoader = () => {
    const location = useLocation();
    const links = useStoreState((state: ApplicationStore) => state.settings.data?.petal?.links ?? {});
    const dashboardPage = useStoreState((state: ApplicationStore) => state.settings.data?.petal?.advanced?.dashboardPage ?? true);
    const { nestId, eggId, tier } = useServerIds();
    const buildPath = usePathBuilder();
    const uuid = ServerContext.useStoreState((state) => state.server.data?.uuid);
    const [enabledAddonIds, setEnabledAddonIds] = React.useState<Set<string>>(new Set());
    const [addonsLoaded, setAddonsLoaded] = React.useState(false);

    React.useEffect(() => {
        if (!uuid) return;
        let active = true;
        setAddonsLoaded(false);
        getServerAddons(uuid)
            .then((addons) => {
                if (active) setEnabledAddonIds(new Set(addons.map((addon) => addon.id)));
            })
            .catch((error) => {
                if (active) {
                    setEnabledAddonIds(new Set());
                    console.error('Failed to load enabled server addons:', error);
                }
            })
            .finally(() => {
                if (active) setAddonsLoaded(true);
            });

        return () => {
            active = false;
        };
    }, [uuid, nestId, eggId]);

    const canShowWithTier = (routePath: string): boolean => {
        const link = Object.values(links ?? {})
            .flatMap((category) => category.links)
            .find((link) => link.url === routePath);

        if (!link) return true;
        if (!Array.isArray(link.tier) || link.tier.length === 0) return true;
        if (tier == null) return true;

        return link.tier.includes(tier);
    };

    return (
        <TransitionRouter>
            <Switch location={location}>
                {routes.server.map((route) => {
                    if (!shouldDisplayRoute(route, nestId, eggId)) return null;
                    if (route.path === '/' && !dashboardPage) return null;
                    const addon = addonLinks.find((item) => item.path === route.path);
                    if (addon && (!addonsLoaded || !enabledAddonIds.has(addon.id))) {
                        return addonsLoaded ? null : (
                            <Route key={route.path} path={buildPath(route.path)} exact>
                                <Spinner centered />
                            </Route>
                        );
                    }

                    const path = getAdjustedPath(route.path, !dashboardPage);
                    const Component = route.component;

                    if (!canShowWithTier(path)) return <PremiumFeature />;

                    return (
                        <PermissionRoute key={path} permission={route.permission} path={buildPath(path)} exact>
                            <Spinner.Suspense>
                                <Component />
                            </Spinner.Suspense>
                        </PermissionRoute>
                    );
                })}

                <Route path={'*'} component={NotFound} />
            </Switch>
        </TransitionRouter>
    );
};
