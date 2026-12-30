import { Metadata } from 'next';
import { WishlistPageView } from './_components/WishlistPageView';

export const metadata: Metadata = {
    title: 'Wishlist',
    description:
        'Track cards you want to buy or trade, set target prices, and move finds to your collection.'
};

export default function DashboardWishlistPage() {
    return <WishlistPageView />;
}
