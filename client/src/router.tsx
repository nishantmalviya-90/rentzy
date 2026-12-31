import { lazy, type ComponentType } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { Shell } from './components/Shell.tsx';
import { Protected } from './lib/auth.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { Browse } from './pages/Browse.tsx';
import { Home } from './pages/Home.tsx';
import { Item } from './pages/Item.tsx';
import { Broken, NotFound } from './pages/NotFound.tsx';

/** These pages download only when someone opens them, so the first page starts faster. */
const later = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await load())[name] }));
const renting = () => import('./pages/Renting.tsx');
const owner = () => import('./pages/Owner.tsx');
const admin = () => import('./pages/Admin.tsx');
const Cart = later(() => import('./pages/Cart.tsx'), 'Cart');
const Favorites = later(renting, 'Favorites');
const Compare = later(renting, 'Compare');
const Bookings = later(renting, 'Bookings');
const BookingDetail = later(() => import('./pages/BookingDetail.tsx'), 'BookingDetail');
const Messages = later(() => import('./pages/Messages.tsx'), 'Messages');
const OwnerLayout = later(owner, 'OwnerLayout');
const OwnerOverview = later(owner, 'OwnerOverview');
const OwnerBookings = later(owner, 'OwnerBookings');
const OwnerItems = later(owner, 'OwnerItems');
const ItemForm = later(() => import('./pages/ItemForm.tsx'), 'ItemForm');
const AdminLayout = later(admin, 'AdminLayout');
const AdminOverview = later(admin, 'AdminOverview');
const AdminItems = later(admin, 'AdminItems');
const AdminBookings = later(admin, 'AdminBookings');
const AdminUsers = later(admin, 'AdminUsers');
const AdminCoupons = later(admin, 'AdminCoupons');
const HowItWorks = later(() => import('./pages/Info.tsx'), 'HowItWorks');
const Credits = later(() => import('./pages/Info.tsx'), 'Credits');

export const router = createBrowserRouter([
  {
    element: <Shell />,
    errorElement: <Broken />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/browse', element: <Browse /> },
      { path: '/items/:id', element: <Item /> },
      { path: '/cart', element: <Cart /> },
      { path: '/compare', element: <Compare /> },
      { path: '/login', element: <AuthPage key="login" mode="login" /> },
      { path: '/signup', element: <AuthPage key="signup" mode="signup" /> },
      { path: '/how-it-works', element: <HowItWorks /> },
      { path: '/credits', element: <Credits /> },
      { path: '/favorites', element: <Protected><Favorites /></Protected> },
      { path: '/bookings', element: <Protected><Bookings /></Protected> },
      { path: '/bookings/:id', element: <Protected><BookingDetail /></Protected> },
      { path: '/messages', element: <Protected><Messages /></Protected> },
      { path: '/messages/:id', element: <Protected><Messages /></Protected> },
      { path: '/owner/items/new', element: <Protected><ItemForm /></Protected> },
      { path: '/owner/items/:id', element: <Protected><ItemForm /></Protected> },
      {
        path: '/owner',
        element: <Protected><OwnerLayout /></Protected>,
        children: [
          { index: true, element: <OwnerOverview /> },
          { path: 'bookings', element: <OwnerBookings /> },
          { path: 'items', element: <OwnerItems /> },
        ],
      },
      {
        path: '/admin',
        element: <Protected admin><AdminLayout /></Protected>,
        children: [
          { index: true, element: <AdminOverview /> },
          { path: 'items', element: <AdminItems /> },
          { path: 'bookings', element: <AdminBookings /> },
          { path: 'users', element: <AdminUsers /> },
          { path: 'coupons', element: <AdminCoupons /> },
          { path: '*', element: <Navigate to="/admin" replace /> },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
