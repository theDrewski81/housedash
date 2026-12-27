"use client";

import { useState } from "react";
import Link from "next/link";
import { EllipsisHorizontalIcon } from "@heroicons/react/24/outline";
import Dialog from "@/components/ui/Dialog";

interface AccountMenuProps {
  userName?: string | null;
  showSettings: boolean;
  onSignOut: () => void;
}

/** Settings and sign out behind one button, for phones. */
export default function AccountMenu({ userName, showSettings, onSignOut }: AccountMenuProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="btn-icon -mr-3"
        aria-label={showSettings ? "Settings and sign out" : "Sign out menu"}
      >
        <EllipsisHorizontalIcon className="h-7 w-7" />
      </button>
      {isOpen && (
        <Dialog label="Account" onClose={() => setIsOpen(false)}>
          {userName && <p className="text-muted">Signed in as {userName}</p>}
          <div className="flex flex-col gap-3">
            {showSettings && (
              <Link href="/dashboard/admin/settings" className="btn btn-raised">
                Settings
              </Link>
            )}
            <button type="button" onClick={onSignOut} className="btn btn-raised">
              Sign Out
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
