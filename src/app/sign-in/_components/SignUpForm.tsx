'use client';
import { useState, useEffect } from 'react';
import { authClient } from '@/src/lib/auth-client';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { validateUsername } from '@/src/shared-types/profile';
import { DEFAULT_AUTH_REDIRECT } from '@/src/lib/authRedirect';

export function SignUpForm({ redirectTo = DEFAULT_AUTH_REDIRECT }: { redirectTo?: string }) {
    const [error, setError] = useState<string | null>(null);
    const [username, setUsername] = useState('');
    const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
    const [checkingUsername, setCheckingUsername] = useState(false);

    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    const usernameValidation = username.length > 0 ? validateUsername(username) : null;

    // Derived: invalid/reserved usernames never read as available without
    // needing setState() inside the effect (react-hooks/set-state-in-effect).
    const effectiveUsernameAvailable =
        !usernameValidation || !usernameValidation.ok ? null : usernameAvailable;

    useEffect(() => {
        if (!usernameValidation || !usernameValidation.ok) return;

        let cancelled = false;
        const normalized = usernameValidation.normalized;
        const timer = setTimeout(async () => {
            setCheckingUsername(true);
            try {
                const { data } = await authClient.isUsernameAvailable({ username: normalized });
                if (!cancelled) {
                    setUsernameAvailable(data?.available ?? null);
                }
            } catch (err) {
                console.error('Error checking username:', err);
            } finally {
                if (!cancelled) {
                    setCheckingUsername(false);
                }
            }
        }, 200);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [username]);

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);

        const validated = validateUsername(username);
        if (!validated.ok) return setError(validated.error);
        if (effectiveUsernameAvailable === false) return setError('Username is taken');

        try {
            const response = await authClient.signUp.email({
                email,
                password,
                username: validated.display,
                name,
                callbackURL: redirectTo
            });

            if (response.error) {
                setError(response.error.message || 'Something went wrong.');
            } else if (response.data.token === null && response.data.user) {
                setName('');
                setUsername('');
                setEmail('');
                setPassword('');
                setError(`Success! Please verify email: ${response.data.user.email}`);
            } else {
                window.location.href = redirectTo;
            }
        } catch {
            setError('Network error.');
        }
    }

    return (
        <div className='space-y-4 py-4'>
            {error && <p className='text-sm font-medium text-red-600 dark:text-red-400'>{error}</p>}
            <form onSubmit={handleSubmit} className='space-y-4'>
                <div className='space-y-2'>
                    <Label htmlFor='signup-name'>Name (Optional)</Label>
                    <Input
                        id='signup-name'
                        placeholder='John Doe'
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>
                <div className='space-y-2'>
                    <Label htmlFor='signup-username'>Username</Label>
                    <div className='relative'>
                        <Input
                            id='signup-username'
                            placeholder='johndoe'
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            className={
                                effectiveUsernameAvailable === false ||
                                (usernameValidation && !usernameValidation.ok)
                                    ? 'border-red-500 focus-visible:ring-red-500'
                                    : ''
                            }
                        />
                        <div className='absolute right-3 top-2.5 text-xs'>
                            {checkingUsername && <span className='text-muted-foreground'>...</span>}
                            {!checkingUsername && effectiveUsernameAvailable === true && (
                                <span className='text-green-500'>✔</span>
                            )}
                            {!checkingUsername && effectiveUsernameAvailable === false && (
                                <span className='text-red-500'>✖</span>
                            )}
                        </div>
                    </div>
                    {usernameValidation && !usernameValidation.ok && (
                        <p className='text-xs text-red-600 dark:text-red-400'>
                            {usernameValidation.error}
                        </p>
                    )}
                </div>
                <div className='space-y-2'>
                    <Label htmlFor='signup-email'>Email</Label>
                    <Input
                        id='signup-email'
                        type='email'
                        placeholder='name@example.com'
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </div>
                <div className='space-y-2'>
                    <Label htmlFor='signup-password'>Password</Label>
                    <Input
                        id='signup-password'
                        type='password'
                        placeholder='Min 8 chars'
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </div>

                <Button
                    type='submit'
                    className='w-full'
                    disabled={!email || password.length < 8 || !effectiveUsernameAvailable}
                >
                    Create Account
                </Button>
            </form>
        </div>
    );
}
