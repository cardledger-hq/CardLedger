'use client';

import { useSearchParams } from 'next/navigation';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { sanitizeAuthRedirectPath } from '@/src/lib/authRedirect';
import { SignInForm } from './SignInForm';
import { SignUpForm } from './SignUpForm';
import { SocialButtons } from './SocialButtons';
import { AuthDivider } from './AuthDivider';

export function AuthCardContent() {
    const searchParams = useSearchParams();
    const redirectTo = sanitizeAuthRedirectPath(searchParams.get('next'));

    return (
        <>
            {/* Social Login First */}
            <SocialButtons redirectTo={redirectTo} />

            <AuthDivider />

            {/* Tabs for Email/Password Only */}
            <Tabs defaultValue='signin' className='mt-4 w-full'>
                <TabsList className='mb-4 grid w-full grid-cols-2'>
                    <TabsTrigger value='signin'>Sign In</TabsTrigger>
                    <TabsTrigger value='signup'>Sign Up</TabsTrigger>
                </TabsList>

                <TabsContent value='signin'>
                    <SignInForm redirectTo={redirectTo} />
                </TabsContent>

                <TabsContent value='signup'>
                    <SignUpForm redirectTo={redirectTo} />
                </TabsContent>
            </Tabs>
        </>
    );
}
