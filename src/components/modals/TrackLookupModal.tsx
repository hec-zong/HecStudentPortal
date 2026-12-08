'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAppStore } from '@/store/use-app-store';
import { Search, ArrowRight } from 'lucide-react';

export function TrackLookupModal() {
  const router = useRouter();
  const { activeModal, setActiveModal } = useAppStore();
  const [appId, setAppId] = React.useState('');
  const isOpen = activeModal === 'track_lookup';

  const handleSearch = (idToSearch: string) => {
    const finalId = idToSearch.trim();
    if (!finalId) return;
    setActiveModal(null);
    router.push(`/track/${encodeURIComponent(finalId)}`);
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && setActiveModal(null)}
    >
      <DialogContent className="rounded-2xl border-[#e5e5e5] bg-white shadow-xl sm:max-w-md">
        <DialogHeader className="space-y-2 text-left">
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-[#87cbde]/15 text-[#27b2d7]">
            <Search className="size-5" />
          </div>
          <DialogTitle className="font-heading text-xl font-bold tracking-tight text-black">
            Track Application Status
          </DialogTitle>
          <DialogDescription className="text-sm text-[#666666]">
            Enter your WIRE Application ID or 1-Link PSID to view real-time
            scrutiny stages and controller comments.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch(appId);
          }}
          className="space-y-4 pt-2"
        >
          <div className="space-y-1.5">
            <Label htmlFor="search-app-id" className="text-xs font-medium">
              Application ID or PSID
            </Label>
            <Input
              id="search-app-id"
              placeholder="e.g. 10009823481239102 or Application Tracking ID"
              value={appId}
              onChange={(e) => setAppId(e.target.value)}
            />
          </div>

          <Button
            type="submit"
            disabled={!appId.trim()}
            className="w-full gap-1.5 font-semibold"
          >
            <span>Inspect Live Pipeline</span>
            <ArrowRight className="size-4" />
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
