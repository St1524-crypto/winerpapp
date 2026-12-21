import { Link, useNavigate } from "@tanstack/react-router";
import { ShoppingCart, Search, User, Menu, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useCart } from "@/hooks/use-cart";
import { useAuth } from "@/hooks/use-auth";
import { useCurrentCompany } from "@/hooks/use-current-company";
import { CompanyLogo } from "@/components/company-logo";
import { useState } from "react";

export function StorefrontHeader() {
  const { count, setOpen } = useCart();
  const { user } = useAuth();
  const { current } = useCurrentCompany();
  const [q, setQ] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate({ to: "/shop/products", search: { q: q.trim(), cat: "", sort: "new", section: "" } });
  };

  const brandName = current?.company_name ?? "源晶商城";
  const brandInitial = brandName.charAt(0);

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="container mx-auto flex h-16 items-center gap-4 px-4">
        <Link to="/shop" className="flex items-center gap-2 shrink-0">
          <CompanyLogo
            src={current?.logo_url}
            alt={brandName}
            fallbackInitial={brandInitial}
            size="md"
            className="rounded-xl bg-white shadow-lg shadow-primary/20 ring-1 ring-primary/30"
          />
          <div className="hidden sm:block">
            <div className="text-sm font-semibold leading-tight">{brandName}</div>
            <div className="text-[10px] text-muted-foreground leading-tight">YJ Store</div>
          </div>
        </Link>

        <form onSubmit={submitSearch} className="flex-1 max-w-xl hidden md:flex relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜尋商品、品牌、SKU..."
            className="pl-9 h-10 bg-muted/40 border-border/50 focus-visible:bg-background"
          />
        </form>

        <nav className="hidden lg:flex items-center gap-0.5 text-sm">
          <Link to="/shop" className="px-2.5 py-1.5 rounded-md hover:bg-accent">首頁</Link>
          <Link to="/shop/products" search={{ q: "", cat: "", sort: "new", section: "" }} className="px-2.5 py-1.5 rounded-md hover:bg-accent">全部商品</Link>
          <Link to="/shop/wholesale" className="px-2.5 py-1.5 rounded-md hover:bg-accent text-primary font-medium">批發專區</Link>
          <Link to="/shop/patents" className="px-2.5 py-1.5 rounded-md hover:bg-accent">專利檢驗區</Link>
          <Link to="/shop/news" className="px-2.5 py-1.5 rounded-md hover:bg-accent">最新消息</Link>
          <Link to="/shop/health" className="px-2.5 py-1.5 rounded-md hover:bg-accent">健康學術</Link>
          <Link to="/shop/academy" className="px-2.5 py-1.5 rounded-md hover:bg-accent">源晶 AI 商學院</Link>
        </nav>

        <div className="flex items-center gap-1 ml-auto">
          <Button variant="ghost" size="icon" className="hidden md:flex" asChild>
            <Link to={user ? "/shop/account" : "/login"}>
              <User className="h-5 w-5" />
            </Link>
          </Button>
          <Button variant="ghost" size="icon" className="hidden sm:flex" asChild>
            <Link to={user ? "/shop/account" : "/login"}>
              <Heart className="h-5 w-5" />
            </Link>
          </Button>
          <Button variant="ghost" size="icon" className="relative" onClick={() => setOpen(true)}>
            <ShoppingCart className="h-5 w-5" />
            {count > 0 && (
              <Badge className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full text-[10px] tabular-nums">{count}</Badge>
            )}
          </Button>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden h-11 w-11" aria-label="開啟選單">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[min(20rem,90vw)] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>選單</SheetTitle>
              </SheetHeader>
              <nav onClick={(event) => { if ((event.target as HTMLElement).closest("a")) setMenuOpen(false); }} className="mt-6 flex flex-col gap-1.5 text-base">
                <Link to="/shop" className="px-4 py-3 rounded-lg font-semibold text-foreground hover:bg-accent active:bg-primary active:text-primary-foreground active:scale-[0.98] transition-all tap-highlight-transparent touch-manipulation [&.active]:bg-primary [&.active]:text-primary-foreground">首頁</Link>
                <Link to="/shop/products" search={{ q: "", cat: "", sort: "new", section: "" }} className="px-4 py-3 rounded-lg font-semibold text-foreground hover:bg-accent active:bg-primary active:text-primary-foreground active:scale-[0.98] transition-all tap-highlight-transparent touch-manipulation [&.active]:bg-primary [&.active]:text-primary-foreground">全部商品</Link>
                <Link to="/shop/wholesale" className="px-4 py-3 rounded-lg font-bold text-primary hover:bg-primary/10 active:bg-primary active:text-primary-foreground active:scale-[0.98] transition-all tap-highlight-transparent touch-manipulation [&.active]:bg-primary [&.active]:text-primary-foreground">批發專區</Link>
                <Link to="/shop/patents" className="px-4 py-3 rounded-lg font-semibold text-foreground hover:bg-accent active:bg-primary active:text-primary-foreground active:scale-[0.98] transition-all tap-highlight-transparent touch-manipulation [&.active]:bg-primary [&.active]:text-primary-foreground">專利檢驗區</Link>
                <Link to="/shop/news" className="px-4 py-3 rounded-lg font-semibold text-foreground hover:bg-accent active:bg-primary active:text-primary-foreground active:scale-[0.98] transition-all tap-highlight-transparent touch-manipulation [&.active]:bg-primary [&.active]:text-primary-foreground">最新消息</Link>
                <Link to="/shop/health" className="px-4 py-3 rounded-lg font-semibold text-foreground hover:bg-accent active:bg-primary active:text-primary-foreground active:scale-[0.98] transition-all tap-highlight-transparent touch-manipulation [&.active]:bg-primary [&.active]:text-primary-foreground">健康學術</Link>
                <Link to="/shop/academy" className="px-4 py-3 rounded-lg font-semibold text-foreground hover:bg-accent active:bg-primary active:text-primary-foreground active:scale-[0.98] transition-all tap-highlight-transparent touch-manipulation [&.active]:bg-primary [&.active]:text-primary-foreground">源晶 AI 商學院</Link>
                <div className="my-2 border-t border-border/60" />
                <Link to={user ? "/shop/account" : "/login"} className="px-4 py-3 rounded-lg font-semibold text-foreground hover:bg-accent active:bg-primary active:text-primary-foreground active:scale-[0.98] transition-all tap-highlight-transparent touch-manipulation [&.active]:bg-primary [&.active]:text-primary-foreground">會員中心</Link>
                <Link to={user ? "/shop/account/orders" : "/login"} className="px-4 py-3 rounded-lg font-semibold text-foreground hover:bg-accent active:bg-primary active:text-primary-foreground active:scale-[0.98] transition-all tap-highlight-transparent touch-manipulation [&.active]:bg-primary [&.active]:text-primary-foreground">我的訂單</Link>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
      <div className="md:hidden border-t border-border/60 px-4 py-2">
        <form onSubmit={submitSearch} className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input type="search" aria-label="搜尋商城商品" enterKeyHint="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋商品名稱或 SKU" className="pl-9 pr-16 h-12 text-base bg-muted/40" />
          <Button type="submit" size="sm" className="absolute right-1 top-1 h-10">搜尋</Button>
        </form>
      </div>
    </header>
  );
}
