import { ChangeEvent, DragEvent, FormEvent, useEffect, useState } from "react";
import { ImagePlus, Lock, LogOut, Trash2, X } from "lucide-react";
import { useCompanion } from "../context/CompanionContext";
import { CompanionAvatar } from "./CompanionAvatar";

export function OwnerAvatarModal() {
  const {
    companion,
    isOwnerModalOpen,
    closeOwnerModal,
    isOwnerAuthenticated,
    ownerSetupRequired,
    ownerAuthSource,
    setupOwnerPassword,
    loginOwner,
    logoutOwner,
    uploadOfficialAvatar,
    removeOfficialAvatar,
  } = useCompanion();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwnerModalOpen) {
      setPassword("");
      setConfirmPassword("");
      setAuthError(null);
      setUploadError(null);
      setUploadSuccess(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeOwnerModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOwnerModalOpen, closeOwnerModal]);

  if (!isOwnerModalOpen) return null;

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (ownerSetupRequired) {
      if (password.trim().length < 8) {
        setAuthError("Please choose a password of at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setAuthError("Passwords do not match.");
        return;
      }
      setSubmittingAuth(true);
      const res = await setupOwnerPassword(password);
      setSubmittingAuth(false);
      if (!res.ok) {
        setAuthError(res.error || "Could not set owner password.");
      } else {
        setPassword("");
        setConfirmPassword("");
      }
      return;
    }

    if (!password.trim()) {
      setAuthError("Please enter your owner password.");
      return;
    }
    setSubmittingAuth(true);
    const res = await loginOwner(password);
    setSubmittingAuth(false);
    if (!res.ok) {
      setAuthError(res.error || "Incorrect owner password.");
    } else {
      setPassword("");
    }
  };

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setUploadError(null);
    setUploadSuccess(null);
    setUploading(true);
    const res = await uploadOfficialAvatar(file);
    setUploading(false);
    if (!res.ok) {
      setUploadError(res.error || "Could not upload image.");
    } else {
      setUploadSuccess(
        "Saved! This exact image is now the official 奶蛙老师 avatar for all visitors."
      );
    }
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
    e.target.value = "";
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const handleRemove = async () => {
    setUploadError(null);
    setUploadSuccess(null);
    const res = await removeOfficialAvatar();
    if (!res.ok) {
      setUploadError(res.error || "Could not remove avatar.");
    } else {
      setUploadSuccess("Official avatar removed.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeOwnerModal();
      }}
    >
      <div className="w-full max-w-md max-h-[90vh] bg-surface border border-line rounded-2xl shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-line shrink-0">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-accent shrink-0" />
            <div>
              <h2
                id="owner-modal-title"
                className="font-display text-lg font-semibold text-ink"
              >
                Owner Settings
              </h2>
              <p className="text-xs text-ink-muted">
                奶蛙教英语 · Official avatar for 奶蛙老师
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeOwnerModal}
            aria-label="Close owner settings"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {!isOwnerAuthenticated ? (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <p className="text-sm text-ink-secondary leading-relaxed">
                {ownerSetupRequired
                  ? "Create your private owner password once so only you can use the Change Avatar button and update the official 奶蛙老师 avatar."
                  : ownerAuthSource === "env"
                    ? "Enter your server-configured owner passcode (OWNER_PASSCODE) to unlock the Change Avatar button."
                    : "Sign in with your owner password to unlock the Change Avatar button."}
              </p>

              <div>
                <label
                  htmlFor="owner-password-input"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  {ownerSetupRequired ? "New owner password" : "Owner password"}
                </label>
                <input
                  id="owner-password-input"
                  type="password"
                  autoComplete={ownerSetupRequired ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    ownerSetupRequired ? "At least 8 characters" : "Enter password"
                  }
                  className="w-full h-11 px-3.5 text-sm bg-canvas border border-line rounded-lg text-ink focus:bg-surface focus:border-accent focus:outline-none"
                />
              </div>

              {ownerSetupRequired && (
                <div>
                  <label
                    htmlFor="owner-password-confirm"
                    className="block text-xs font-medium text-ink-secondary mb-1.5"
                  >
                    Confirm password
                  </label>
                  <input
                    id="owner-password-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full h-11 px-3.5 text-sm bg-canvas border border-line rounded-lg text-ink focus:bg-surface focus:border-accent focus:outline-none"
                  />
                </div>
              )}

              {authError && (
                <p role="alert" className="text-xs text-rose-700">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full h-11 px-4 text-sm font-medium text-white bg-accent hover:bg-accent-hover disabled:opacity-50 rounded-lg transition-colors"
              >
                {submittingAuth
                  ? "Verifying..."
                  : ownerSetupRequired
                    ? "Set password & open Change Avatar"
                    : "Sign in to Change Avatar"}
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Live preview of exact official image */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={onDrop}
                className={`flex flex-col items-center gap-2 rounded-xl border p-5 transition-colors ${
                  isDragging
                    ? "border-accent bg-accent-soft"
                    : "border-line bg-canvas"
                }`}
              >
                <div className="w-40 flex justify-center">
                  <CompanionAvatar size="stage" />
                </div>
                <p className="text-sm font-semibold text-ink mt-1">奶蛙老师</p>
                <p className="text-xs text-ink-muted text-center">
                  {companion.imageUrl
                    ? "Saved official avatar visible to all visitors"
                    : "No official avatar uploaded yet"}
                </p>
              </div>

              {/* Native label + sr-only file input works reliably on iOS Safari, Android Chrome, and WebViews */}
              <div className="space-y-2.5">
                <input
                  id="owner-avatar-file-input"
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={onInputChange}
                  className="sr-only"
                />
                <label
                  htmlFor="owner-avatar-file-input"
                  className={`w-full h-12 px-5 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors select-none ${
                    uploading ? "opacity-60 pointer-events-none" : ""
                  }`}
                >
                  <ImagePlus className="w-4 h-4 shrink-0" />
                  <span>{uploading ? "Saving avatar..." : "Change Avatar"}</span>
                </label>
                <p className="text-xs text-ink-muted text-center leading-relaxed">
                  Select a PNG, JPG, WebP, or GIF image from your phone or computer (up to 10 MB). Saved exactly as uploaded with no redraw, resize, or color changes.
                </p>
              </div>

              {uploadError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {uploadError}
                </div>
              )}
              {uploadSuccess && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 font-medium">
                  {uploadSuccess}
                </div>
              )}

              <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
                {companion.imageUrl ? (
                  <button
                    type="button"
                    onClick={handleRemove}
                    className="min-h-[40px] px-2 inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 hover:text-rose-800 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove avatar</span>
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={logoutOwner}
                  className="min-h-[40px] px-2 inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
