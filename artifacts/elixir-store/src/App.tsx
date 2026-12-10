import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { LanguageProvider } from './lib/i18n-context';
import NotFound from '@/pages/not-found';
import { Elixir } from './Elixir';
import { StoreShell } from './components/store-shell';
import {
  AccountPage,
  CartPage,
  CheckoutPage,
  OrderDetailPage,
  ProductDetailPage,
  ProductsPage,
} from './pages/store-pages';
import {
  GuestOrderDetailPage,
  GuestOrdersPage,
} from './pages/guest-orders-pages';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

const queryClient = new QueryClient();

function Router() {
  return (
    <StoreShell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={Elixir} />
          <Route path="/products" component={ProductsPage} />
          <Route path="/products/:id" component={ProductDetailPage} />
          <Route path="/cart" component={CartPage} />
          <Route path="/checkout" component={CheckoutPage} />
          <Route path="/account" component={AccountPage} />
          <Route path="/orders/:id" component={OrderDetailPage} />
          <Route path="/guest-orders" component={GuestOrdersPage} />
          <Route path="/guest-orders/:id" component={GuestOrderDetailPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </StoreShell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <LanguageProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </LanguageProvider>
  );
}

export default App;
