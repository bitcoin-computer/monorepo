"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Modal, Auth, useUtilsComponents, Drawer } from "./index";
import { useEffect, useState } from "react";
import { Menu, Monitor, Moon, Sun } from "lucide-react";
import { Chain, Network } from "../types/common";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useOptionalTheme } from "@/components/theme-provider";

const modalTitle = "Connect to Node";
const modalId = "unsupported-config-modal";
export const signInModal = "sign-in-modal";

const navLinkClass =
  "block whitespace-nowrap rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-muted hover:text-primary md:px-0 md:py-0 md:hover:bg-transparent";

const chains: Chain[] = ["LTC", "BTC"];
const networks: Network[] = ["mainnet", "testnet", "regtest"];

function formatChainAndNetwork(chain?: Chain, network?: Network) {
  if (!chain || !network) return "";
  const map = {
    mainnet: "",
    testnet: "t",
    regtest: "r",
  };
  const prefix = map[network];
  return `${prefix}${chain}`;
}

function ModalContent() {
  const [url, setUrl] = useState<string>("");
  function setNetwork(e: React.SyntheticEvent) {
    e.preventDefault();
    localStorage.setItem("URL", url);
  }

  function closeModal() {
    Modal.get(modalId).hide();
  }

  return (
    <form onSubmit={setNetwork}>
      <div className="grid gap-2 p-4 md:p-5">
        <Label htmlFor="url">
          Please insert the URL of a node for your desired configuration
        </Label>
        <Input
          onChange={(e) => setUrl(e.target.value)}
          value={url}
          type="text"
          name="url"
          id="url"
          placeholder="http://127.0.0.1:1031"
          required
        />
        <p className="mt-2 text-sm text-foreground">
          Want to run your own node? Click{" "}
          <Link
            href="https://github.com/bitcoin-computer/monorepo/tree/main/packages/node#readme"
            target="_blank"
            className="font-medium text-primary hover:underline"
          >
            here
          </Link>
        </p>
      </div>
      <div className="flex items-center gap-3 border-t border-border p-4 md:p-5">
        <Button type="submit">Connect</Button>
        <Button type="button" variant="outline" onClick={closeModal}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function SignInItem({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <li>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          onNavigate?.();
          // Opening on the same click is also an outside press on the mounted dialog.
          window.setTimeout(() => Modal.showModal(signInModal), 0);
        }}
      >
        Sign in
      </Button>
    </li>
  );
}

function ChainMenu({ onNavigate }: { onNavigate?: () => void }) {
  const [dropDownLabel, setDropDownLabel] = useState<string>("LTC");
  const { toast } = useUtilsComponents();

  useEffect(() => {
    const { chain, network } = Auth.defaultConfiguration();
    setDropDownLabel(
      formatChainAndNetwork(chain, network)
        ? formatChainAndNetwork(chain, network)
        : formatChainAndNetwork("LTC", "regtest"),
    );
  }, []);

  const setChainAndNetwork = (chain: Chain, network: Network) => {
    try {
      localStorage.setItem("CHAIN", chain);
      localStorage.setItem("NETWORK", network);
      setDropDownLabel(
        formatChainAndNetwork(chain, network)
          ? formatChainAndNetwork(chain, network)
          : formatChainAndNetwork("LTC", "regtest"),
      );
      onNavigate?.();
      window.location.assign("/");
    } catch (error) {
      if (error instanceof Error) {
        toast.error(`Error setting chain and network: ${error.message}`);
        Modal.get(modalId).show();
      }
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="font-medium">
          {dropDownLabel}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {chains.map((chain, chainIndex) => (
          <DropdownMenuGroup key={chain}>
            {chainIndex > 0 ? <DropdownMenuSeparator /> : null}
            {networks.map((network) => (
              <DropdownMenuItem
                key={`${chain}-${network}`}
                onSelect={() => setChainAndNetwork(chain, network)}
              >
                {chain} {network}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NotLoggedMenu({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-1 md:flex-row md:items-center md:gap-4">
      <li>
        <ChainMenu onNavigate={onNavigate} />
      </li>
      <SignInItem onNavigate={onNavigate} />
    </ul>
  );
}

function WalletItem({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <li className={navLinkClass} onClickCapture={onNavigate}>
      <Drawer.ShowDrawer text="Wallet" id="wallet-drawer" />
    </li>
  );
}

const capitalizeFirstLetter = (s: string) =>
  s.charAt(0).toUpperCase() + s.slice(1);

function Item({ dest, onNavigate }: { dest: string; onNavigate?: () => void }) {
  return (
    <li>
      <Link
        href={`/${dest}`}
        id={`${dest}-button`}
        onClick={onNavigate}
        className={navLinkClass}
      >
        {capitalizeFirstLetter(dest)}
      </Link>
    </li>
  );
}

export function LoggedInMenu({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-1 md:flex-row md:items-center md:gap-4">
      <Item dest="mine" onNavigate={onNavigate} />
      <Item dest="mint" onNavigate={onNavigate} />
      <WalletItem onNavigate={onNavigate} />
    </ul>
  );
}

function ThemeMenu() {
  const theme = useOptionalTheme();
  if (!theme) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="Theme">
          <Sun className="size-4 dark:hidden" />
          <Moon className="hidden size-4 dark:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => theme.setTheme("light")}>
          <Sun /> Light
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => theme.setTheme("dark")}>
          <Moon /> Dark
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => theme.setTheme("system")}>
          <Monitor /> System
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MenuLinks({ onNavigate }: { onNavigate?: () => void }) {
  if (Auth.isLoggedIn()) return <LoggedInMenu onNavigate={onNavigate} />;
  return <NotLoggedMenu onNavigate={onNavigate} />;
}

export function Logo() {
  const { chain } = Auth.defaultConfiguration();
  const AppName =
    chain === "LTC"
      ? "Lite Chess"
      : chain === "DOGE"
        ? "Doge Chess"
        : chain === "PEPE"
          ? "Pepe Chess"
          : "Bit Chess";
  return (
    <Link href="/" className="flex min-w-0 items-center gap-3">
      <img src="/logo.png" className="h-8 shrink-0 sm:h-10" alt="Bitcoin Computer Logo" />
      <span className="truncate text-xl font-semibold whitespace-nowrap text-foreground sm:text-2xl">
        {AppName}
      </span>
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <>
      {Auth.isLoggedIn() ? null : (
        <Modal.Component title={modalTitle} content={ModalContent} id={modalId} />
      )}
      <nav className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="mx-auto flex max-w-screen-xl flex-wrap items-center justify-between gap-3 p-4">
          <Logo />
          <div className="ml-auto flex items-center gap-1 md:hidden">
            <ThemeMenu />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-expanded={menuOpen}
              aria-controls="navbar-menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu />
              <span className="sr-only">Open main menu</span>
            </Button>
          </div>
          <div className="hidden items-center gap-4 md:flex">
            <MenuLinks />
            <ThemeMenu />
          </div>
        </div>
      </nav>
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="right" className="md:hidden" id="navbar-menu">
          <SheetHeader>
            <SheetTitle>Menu</SheetTitle>
          </SheetHeader>
          <div className="px-4">
            <MenuLinks onNavigate={() => setMenuOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
