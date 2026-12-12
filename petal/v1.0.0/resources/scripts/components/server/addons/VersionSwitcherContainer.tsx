import React, { FormEvent, useEffect, useState } from 'react';
import ServerContentBlock from '@/components/elements/ServerContentBlock';
import Spinner from '@/components/elements/Spinner';
import { AdjustmentsIcon } from '@heroicons/react/outline';
import { Button } from '@/components/elements/button';
import { ServerContext } from '@/state/server';
import http from '@/api/http';
import useFlash from '@/plugins/useFlash';
import { getServerAddon } from '@/api/server/addons';

interface Variable {
    name: string;
    env: string;
    value: string;
    default: string;
}

export default function VersionSwitcherContainer() {
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const { addError, addFlash } = useFlash();
    const [available, setAvailable] = useState<boolean | null>(null);
    const [variables, setVariables] = useState<Variable[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState('');
    const [values, setValues] = useState<Record<string, string>>({});

    useEffect(() => {
        getServerAddon(uuid, 'version-switcher')
            .then(async () => {
                setAvailable(true);
                const { data } = await http.get(
                    `/api/client/servers/${uuid}/addons/version-switcher/variables`
                );
                const entries: Variable[] = Array.isArray(data.variables) ? data.variables : [];
                setVariables(entries);
                setValues(Object.fromEntries(entries.map((entry) => [entry.env, entry.value])));
            })
            .catch(() => setAvailable(false))
            .finally(() => setLoading(false));
    }, [uuid]);

    const submit = async (event: FormEvent, variable: Variable) => {
        event.preventDefault();
        setSaving(variable.env);
        try {
            await http.put(`/api/client/servers/${uuid}/addons/version-switcher/variables`, {
                env: variable.env,
                value: values[variable.env] ?? '',
            });
            addFlash({
                type: 'success',
                key: 'server-addons',
                message: `${variable.name} was updated.`,
            });
        } catch (reason: any) {
            addError({
                message: reason?.response?.data?.errors?.[0]?.detail || reason?.message || 'Could not update the variable.',
                key: 'server-addons',
            });
        } finally {
            setSaving('');
        }
    };

    if (available === null || loading) return <Spinner centered />;
    if (!available) {
        return (
            <ServerContentBlock title='Egg Version Variables' icon={AdjustmentsIcon} showFlashKey='server-addons'>
                <div className='m-6 rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                    This addon is disabled or incompatible with this server.
                </div>
            </ServerContentBlock>
        );
    }

    return (
        <ServerContentBlock title='Egg Version Variables' icon={AdjustmentsIcon} showFlashKey='server-addons'>
            <div className='m-6 space-y-4'>
                <p className='max-w-3xl text-sm text-gray-300'>
                    Update only egg variables that the panel marks as editable and that identify a server or
                    game version. A version change may require reinstalling or restarting the server.
                </p>
                {variables.length === 0 ? (
                    <div className='rounded-box border border-dashed border-gray-500 p-8 text-center text-gray-300'>
                        This egg does not expose a version or JARFILE variable.
                    </div>
                ) : (
                    variables.map((variable) => (
                        <form
                            key={variable.env}
                            onSubmit={(event) => void submit(event, variable)}
                            className='rounded-box border border-gray-500 bg-gray-700 p-5'
                        >
                            <label className='block text-sm text-gray-200' htmlFor={`variable-${variable.env}`}>
                                {variable.name}
                            </label>
                            <input
                                id={`variable-${variable.env}`}
                                className='mt-2 w-full rounded-component border border-gray-500 bg-gray-800 px-3 py-2 text-gray-50'
                                value={values[variable.env] ?? ''}
                                onChange={(event) =>
                                    setValues((current) => ({ ...current, [variable.env]: event.target.value }))
                                }
                                maxLength={255}
                                required
                            />
                            <p className='mt-2 text-xs text-gray-400'>Default: {variable.default || 'None'}</p>
                            <Button className='mt-4' type='submit' disabled={saving === variable.env}>
                                {saving === variable.env ? 'Saving...' : 'Save variable'}
                            </Button>
                        </form>
                    ))
                )}
            </div>
        </ServerContentBlock>
    );
}
