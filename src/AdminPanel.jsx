import { useState, useEffect, useRef, useCallback } from "react";
import { useContent } from "./ContentContext.jsx";
import { supabase } from "./supabaseClient.js";

function deepUpdate(prev, path, value) {
  const keys = path.split(".");
  const newObj = Array.isArray(prev) ? [...prev] : { ...prev };
  let cur = newObj;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    cur[k] = Array.isArray(cur[k]) ? [...cur[k]] : { ...cur[k] };
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = value;
  return newObj;
}

function ImageUploader({
  label,
  value,
  onChange,
  bucket = "site-assets",
  showBackgroundRemoval = true,
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [removingBg, setRemovingBg] = useState(false);
  const [bgError, setBgError] = useState(null);
  const lastFileRef = useRef(null);
  const inputRef = useRef(null);

  const handleFile = async (file) => {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    lastFileRef.current = file;
    const ext = file.name.split(".").pop();
    const fileName = `${label.replace(/\s+/g, "_").toLowerCase()}_${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from(bucket)
      .upload(fileName, file, { upsert: true });

    if (error) {
      console.error("Upload error:", error);
      setUploadError(
        error.message === "row-level security policy violation" || error.statusCode === "403"
          ? "Upload failed — make sure you're signed in as the admin account, then try again."
          : "Upload failed. Please try again."
      );
      setUploading(false);
      return;
    }

    const { data: urlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(fileName);

    onChange(urlData.publicUrl);
    setUploading(false);
  };

  const handleRemoveBackground = async () => {
    if (!lastFileRef.current && !value) return;

    setRemovingBg(true);
    setBgError(null);

    try {
      let imageSource;
      if (lastFileRef.current) {
        imageSource = lastFileRef.current;
      } else {
        const response = await fetch(value);
        const blob = await response.blob();
        imageSource = blob;
      }

      const { removeBackground } = await import("@imgly/background-removal");
      const resultBlob = await removeBackground(imageSource, {
        output: { format: "image/png" },
      });

      const pngFile = new File(
        [resultBlob],
        `${label.replace(/\s+/g, "_").toLowerCase()}_transparent_${Date.now()}.png`,
        { type: "image/png" }
      );

      lastFileRef.current = pngFile;

      const { error } = await supabase.storage
        .from(bucket)
        .upload(pngFile.name, pngFile, { upsert: true });

      if (error) {
        console.error("Upload error:", error);
        setBgError("Failed to save processed image.");
        setRemovingBg(false);
        return;
      }

      const { data: urlData } = supabase.storage
        .from(bucket)
        .getPublicUrl(pngFile.name);

      onChange(urlData.publicUrl);
    } catch (err) {
      console.error("Background removal error:", err);
      setBgError("Could not remove background. Try a different image.");
    }

    setRemovingBg(false);
  };

  return (
    <div>
      <label className="block text-sm font-body text-gray-300 mb-2">{label}</label>
      <div className="flex items-center gap-4">
        {value && (
          <img
            src={value}
            alt={label}
            className="w-20 h-20 object-contain rounded border border-white/10 bg-[#0f1113] bg-[linear-gradient(45deg,#1a1d21_25%,transparent_25%,transparent_75%,#1a1d21_75%,#1a1d21),linear-gradient(45deg,#1a1d21_25%,transparent_25%,transparent_75%,#1a1d21_75%,#1a1d21)] bg-[length:12px_12px] bg-[position:0_0,6px_6px]"
          />
        )}
        <div className="flex flex-col gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading || removingBg}
            className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-500 transition-colors disabled:opacity-50"
          >
            {uploading ? "Uploading..." : "Upload Image"}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              disabled={removingBg}
              className="px-4 py-2 bg-red-600/20 text-red-400 text-sm rounded hover:bg-red-600/30 transition-colors disabled:opacity-50"
            >
              Remove
            </button>
          )}
        </div>
      </div>

      {showBackgroundRemoval && value && !uploading && (
        <button
          type="button"
          onClick={handleRemoveBackground}
          disabled={removingBg}
          className="mt-3 px-4 py-2 bg-purple-600 text-white text-sm rounded hover:bg-purple-500 transition-colors disabled:opacity-50"
        >
          {removingBg ? "Removing background..." : "Remove Background"}
        </button>
      )}

      {removingBg && (
        <p className="mt-2 text-xs text-gray-500">
          Processing in your browser — this can take a few seconds for large images.
        </p>
      )}

      {uploadError && (
        <p className="mt-2 text-xs text-red-400">{uploadError}</p>
      )}

      {bgError && (
        <p className="mt-2 text-xs text-red-400">{bgError}</p>
      )}

      {value && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full mt-2 px-3 py-2 bg-black/30 border border-white/10 rounded text-gray-300 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      )}
    </div>
  );
}

function DocumentUploader({ label, value, onChange }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const handleFile = async (file) => {
    if (!file) return;
    setError(null);
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please choose a PDF file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("PDFs must be smaller than 10 MB.");
      return;
    }

    setUploading(true);
    const safeLabel = label.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
    const fileName = `${safeLabel}_${Date.now()}.pdf`;
    const { error: uploadError } = await supabase.storage
      .from("site-assets")
      .upload(fileName, file, { upsert: true, contentType: "application/pdf" });

    if (uploadError) {
      console.error("Document upload error:", uploadError);
      setError("Upload failed. Please make sure you are signed in as the admin.");
      setUploading(false);
      return;
    }

    const { data } = supabase.storage.from("site-assets").getPublicUrl(fileName);
    onChange(data.publicUrl);
    setUploading(false);
  };

  return (
    <div>
      <label className="block text-sm font-body text-gray-300 mb-2">{label}</label>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(event) => handleFile(event.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-500 transition-colors disabled:opacity-50"
        >
          {uploading ? "Uploading..." : value ? "Replace PDF" : "Upload PDF"}
        </button>
        {value && (
          <>
            <a
              href={value}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-blue-400 hover:text-blue-300"
            >
              Open current PDF
            </a>
            <button
              type="button"
              onClick={() => onChange("")}
              disabled={uploading}
              className="px-3 py-2 bg-red-600/20 text-red-400 text-sm rounded hover:bg-red-600/30 transition-colors disabled:opacity-50"
            >
              Remove
            </button>
          </>
        )}
      </div>
      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
    </div>
  );
}

function ToggleField({ label, checked, onChange }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer text-sm text-gray-300">
      <input
        type="checkbox"
        checked={Boolean(checked)}
        onChange={(event) => onChange(event.target.checked)}
        className="w-4 h-4 accent-blue-600"
      />
      {label}
    </label>
  );
}

function TextField({ label, value, onChange, placeholder, multiline }) {
  if (multiline) {
    return (
      <div>
        <label className="block text-sm font-body text-gray-300 mb-2">{label}</label>
        <textarea
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-blue-500 text-sm font-body resize-none"
        />
      </div>
    );
  }
  return (
    <div>
      <label className="block text-sm font-body text-gray-300 mb-2">{label}</label>
      <input
        type="text"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-blue-500 text-sm font-body"
      />
    </div>
  );
}

function ColorField({ label, value, onChange }) {
  return (
    <div>
      <label className="block text-sm font-body text-gray-300 mb-2">{label}</label>
      <div className="flex items-center gap-3">
        <input
          type="color"
          value={value || "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="w-12 h-10 rounded border border-white/10 bg-transparent cursor-pointer"
        />
        <input
          type="text"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded text-white font-mono text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>
    </div>
  );
}

function Section({ title, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-white/10 rounded-lg bg-white/[0.02] overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/5 transition-colors"
      >
        <span className="font-heading font-600 text-white uppercase tracking-wide text-sm">
          {title}
        </span>
        <svg
          className={`w-5 h-5 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="px-5 pb-5 pt-2 space-y-4">{children}</div>
      )}
    </div>
  );
}

function QuoteRequests() {
  const [requests, setRequests] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("quote_requests")
      .select("id, name, email, company, message, status, internal_note, created_at, updated_at")
      .order("created_at", { ascending: false });
    if (!error) {
      setRequests(data || []);
      setActionError(null);
    } else {
      setRequests([]);
      setActionError("Could not load quote requests.");
    }
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel("quote_requests_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "quote_requests" },
        () => load()
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [load]);

  const updateRequest = async (id, updates) => {
    setBusyId(id);
    setActionError(null);
    const { data, error } = await supabase
      .from("quote_requests")
      .update(updates)
      .eq("id", id)
      .select("id, status, internal_note, updated_at")
      .maybeSingle();
    setBusyId(null);
    if (error || !data) {
      setActionError("Could not save that request update.");
      return false;
    }
    setRequests((prev) =>
      prev.map((request) =>
        request.id === id ? { ...request, ...data } : request
      )
    );
    return true;
  };

  const handleDelete = async (id) => {
    setBusyId(id);
    setActionError(null);
    const { error } = await supabase
      .from("quote_requests")
      .delete()
      .eq("id", id);
    setBusyId(null);
    if (error) {
      setActionError("Could not delete that request.");
      return;
    }
    setRequests((prev) => prev.filter((request) => request.id !== id));
  };

  if (requests === null) {
    return <p className="text-sm text-gray-500 font-body">Loading requests...</p>;
  }

  const normalizedSearch = search.trim().toLowerCase();
  const visibleRequests = requests.filter((request) => {
    const matchesStatus = filter === "all" || request.status === filter;
    const searchableText = [
      request.name,
      request.email,
      request.company,
      request.message,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return matchesStatus && (!normalizedSearch || searchableText.includes(normalizedSearch));
  });

  const counts = requests.reduce(
    (result, request) => {
      result[request.status] = (result[request.status] || 0) + 1;
      return result;
    },
    { new: 0, contacted: 0, closed: 0 }
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {["new", "contacted", "closed"].map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded border px-3 py-2 text-left transition-colors ${
              filter === status
                ? "border-blue-400/50 bg-blue-500/15"
                : "border-white/10 bg-black/20 hover:bg-white/5"
            }`}
          >
            <span className="block text-xs uppercase tracking-wide text-gray-500">{status}</span>
            <span className="block text-lg text-white font-heading">{counts[status]}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search requests..."
          className="flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="px-3 py-2 bg-[#111315] border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="all">All requests</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {actionError && <p className="text-sm text-red-400">{actionError}</p>}

      {visibleRequests.length === 0 ? (
        <p className="text-sm text-gray-500 font-body">
          {requests.length === 0
            ? "No quote requests yet. Messages from the contact form will appear here."
            : "No requests match this search or filter."}
        </p>
      ) : (
        visibleRequests.map((request) => (
          <div
            key={request.id}
            className="p-4 bg-black/20 border border-white/10 rounded space-y-3"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-white text-sm font-600 font-body">
                  {request.name}
                  {request.company ? (
                    <span className="text-gray-400 font-400"> — {request.company}</span>
                  ) : null}
                </p>
                <a
                  href={`mailto:${request.email}`}
                  className="text-blue-400 hover:text-blue-300 text-sm font-body"
                >
                  {request.email}
                </a>
                <p className="text-gray-500 text-xs mt-1">
                  Received {new Date(request.created_at).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(request.id)}
                disabled={busyId === request.id}
                className="px-3 py-1.5 bg-red-600/20 text-red-400 text-xs rounded hover:bg-red-600/30 transition-colors disabled:opacity-50 flex-shrink-0"
              >
                {busyId === request.id ? "Working..." : "Delete"}
              </button>
            </div>

            <p className="text-gray-300 text-sm font-body whitespace-pre-wrap">
              {request.message}
            </p>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs text-gray-500">
                Status
                <select
                  value={request.status}
                  onChange={(event) => updateRequest(request.id, { status: event.target.value })}
                  disabled={busyId === request.id}
                  className="mt-1 w-full px-3 py-2 bg-[#111315] border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="closed">Closed</option>
                </select>
              </label>
              <label className="text-xs text-gray-500">
                Private note
                <textarea
                  defaultValue={request.internal_note || ""}
                  onBlur={(event) => {
                    const nextNote = event.target.value;
                    if (nextNote !== (request.internal_note || "")) {
                      updateRequest(request.id, { internal_note: nextNote || null });
                    }
                  }}
                  rows={2}
                  placeholder="Add a note for yourself..."
                  disabled={busyId === request.id}
                  className="mt-1 w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm resize-none focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
                />
              </label>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function ReviewApprovals() {
  const [reviews, setReviews] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("customer_reviews")
      .select("id, name, location, rating, text, is_approved, created_at")
      .order("created_at", { ascending: false });
    if (!error) setReviews(data || []);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel("admin_reviews_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "customer_reviews" },
        () => load()
      )
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [load]);

  const handleToggle = async (review) => {
    setBusyId(review.id);
    const { error } = await supabase
      .from("customer_reviews")
      .update({ is_approved: !review.is_approved })
      .eq("id", review.id);
    setBusyId(null);
    if (!error) {
      setReviews((prev) =>
        prev.map((r) =>
          r.id === review.id ? { ...r, is_approved: !review.is_approved } : r
        )
      );
    }
  };

  const handleDelete = async (id) => {
    setBusyId(id);
    const { error } = await supabase
      .from("customer_reviews")
      .delete()
      .eq("id", id);
    setBusyId(null);
    if (!error) setReviews((prev) => prev.filter((r) => r.id !== id));
  };

  if (reviews === null) {
    return <p className="text-sm text-gray-500 font-body">Loading reviews...</p>;
  }

  if (reviews.length === 0) {
    return (
      <p className="text-sm text-gray-500 font-body">
        No customer reviews submitted yet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {reviews.map((r) => (
        <div
          key={r.id}
          className="p-4 bg-black/20 border border-white/10 rounded space-y-2"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-white text-sm font-600 font-body">
                {r.name}
                {r.location ? (
                  <span className="text-gray-400 font-400"> — {r.location}</span>
                ) : null}
                <span className="text-yellow-400 ml-2">{"★".repeat(r.rating)}</span>
              </p>
              <p className="text-gray-500 text-xs mt-1">
                {new Date(r.created_at).toLocaleString()}
              </p>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => handleToggle(r)}
                disabled={busyId === r.id}
                className={`px-3 py-1.5 text-xs rounded transition-colors disabled:opacity-50 ${
                  r.is_approved
                    ? "bg-green-500/20 text-green-400 hover:bg-green-500/30"
                    : "bg-white/10 text-gray-300 hover:bg-white/20"
                }`}
              >
                {busyId === r.id
                  ? "..."
                  : r.is_approved
                  ? "Approved ✓"
                  : "Approve"}
              </button>
              <button
                type="button"
                onClick={() => handleDelete(r.id)}
                disabled={busyId === r.id}
                className="px-3 py-1.5 bg-red-600/20 text-red-400 text-xs rounded hover:bg-red-600/30 transition-colors disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          </div>
          <p className="text-gray-300 text-sm font-body">{r.text}</p>
        </div>
      ))}
    </div>
  );
}

function AdminPanel({ onExit }) {
  const { content, setContent, updateContent } = useContent();
  const [saveStatus, setSaveStatus] = useState("idle");
  const saveTimer = useRef(null);

  const contentRef = useRef(content);
  contentRef.current = content;

  const scheduleSave = useCallback(
    (newContent) => {
      setContent(newContent);
      setSaveStatus("saving");
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        const ok = await updateContent(newContent);
        setSaveStatus(ok ? "saved" : "error");
        setTimeout(() => setSaveStatus("idle"), 2000);
      }, 800);
    },
    [setContent, updateContent]
  );

  const update = useCallback(
    (path, value) => {
      scheduleSave(deepUpdate(contentRef.current, path, value));
    },
    [scheduleSave]
  );

  const c = content;

  return (
    <div className="min-h-screen bg-[#0a0b0d] font-body">
      {/* Top bar */}
      <div className="sticky top-0 z-50 bg-[#111315] border-b border-white/10 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="font-heading font-700 text-white text-xl uppercase tracking-wide">
            Admin Panel
          </h1>
          <span
            className={`text-xs px-3 py-1 rounded-full font-body ${
              saveStatus === "saving"
                ? "bg-yellow-500/20 text-yellow-400"
                : saveStatus === "saved"
                ? "bg-green-500/20 text-green-400"
                : saveStatus === "error"
                ? "bg-red-500/20 text-red-400"
                : "bg-white/5 text-gray-400"
            }`}
          >
            {saveStatus === "saving"
              ? "Saving..."
              : saveStatus === "saved"
              ? "Saved"
              : saveStatus === "error"
              ? "Save failed"
              : "All changes saved"}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              onExit();
            }}
            className="px-5 py-2 bg-white/10 text-white text-sm rounded hover:bg-white/20 transition-colors font-body"
          >
            View Live Site
          </a>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="px-5 py-2 bg-white/5 text-gray-300 text-sm rounded hover:bg-white/10 transition-colors font-body"
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-8 space-y-4">
        {/* Brand & Logo */}
        <Section title="Brand & Logo" defaultOpen>
          <TextField
            label="Brand Name (First Part)"
            value={c.brand?.name}
            onChange={(v) => update("brand.name", v)}
          />
          <TextField
            label="Brand Name (Second Part)"
            value={c.brand?.nameSecond}
            onChange={(v) => update("brand.nameSecond", v)}
          />
          <ImageUploader
            label="Logo (uploads and replaces text)"
            value={c.brand?.logoUrl}
            onChange={(v) => update("brand.logoUrl", v)}
          />
          <ImageUploader
            label="Browser Tab Icon (favicon)"
            value={c.brand?.faviconUrl}
            onChange={(v) => update("brand.faviconUrl", v)}
            showBackgroundRemoval={false}
          />
          <ToggleField
            label="Show the business name beside the logo"
            checked={c.brand?.showNameBesideLogo}
            onChange={(v) => update("brand.showNameBesideLogo", v)}
          />
          <p className="text-xs text-gray-500">
            Use a square PNG, JPG, or ICO image. It appears in the browser tab
            after saving.
          </p>
          {c.brand?.logoUrl && (
            <p className="text-xs text-gray-500">
              When a logo is uploaded, it replaces the text brand name in the
              navbar and footer.
            </p>
          )}
        </Section>

        {/* Colors */}
        <Section title="Website Colors" defaultOpen>
          <ColorField
            label="Primary Color (buttons, accents, highlights)"
            value={c.colors?.primary}
            onChange={(v) => update("colors.primary", v)}
          />
          <ColorField
            label="Primary Hover Color"
            value={c.colors?.primaryHover}
            onChange={(v) => update("colors.primaryHover", v)}
          />
          <ColorField
            label="Secondary Color"
            value={c.colors?.secondary}
            onChange={(v) => update("colors.secondary", v)}
          />
          <ColorField
            label="Accent Color"
            value={c.colors?.accent}
            onChange={(v) => update("colors.accent", v)}
          />
        </Section>

        {/* Hero */}
        <Section title="Hero Section">
          <ImageUploader
            label="Hero Background Image"
            value={c.hero?.image}
            onChange={(v) => update("hero.image", v)}
          />
          <TextField
            label="Eyebrow Text (small label above title)"
            value={c.hero?.eyebrow}
            onChange={(v) => update("hero.eyebrow", v)}
          />
          <TextField
            label="Title Line 1"
            value={c.hero?.titleLine1}
            onChange={(v) => update("hero.titleLine1", v)}
          />
          <TextField
            label="Title Line 2 (accent color)"
            value={c.hero?.titleLine2}
            onChange={(v) => update("hero.titleLine2", v)}
          />
          <TextField
            label="Description"
            value={c.hero?.description}
            onChange={(v) => update("hero.description", v)}
            multiline
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="Primary Button Text"
              value={c.hero?.button1Text}
              onChange={(v) => update("hero.button1Text", v)}
            />
            <TextField
              label="Secondary Button Text"
              value={c.hero?.button2Text}
              onChange={(v) => update("hero.button2Text", v)}
            />
          </div>
          <div>
            <label className="block text-sm font-body text-gray-300 mb-2">
              Stats
            </label>
            {c.hero?.stats?.map((stat, i) => (
              <div key={i} className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={stat.value}
                  onChange={(e) =>
                    update(`hero.stats.${i}.value`, e.target.value)
                  }
                  placeholder="Value"
                  className="w-24 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <input
                  type="text"
                  value={stat.label}
                  onChange={(e) =>
                    update(`hero.stats.${i}.label`, e.target.value)
                  }
                  placeholder="Label"
                  className="flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            ))}
          </div>
        </Section>

        {/* About */}
        <Section title="About Section">
          <ImageUploader
            label="About Image"
            value={c.about?.image}
            onChange={(v) => update("about.image", v)}
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="Badge Text"
              value={c.about?.badge}
              onChange={(v) => update("about.badge", v)}
            />
            <TextField
              label="Badge Label"
              value={c.about?.badgeLabel}
              onChange={(v) => update("about.badgeLabel", v)}
            />
          </div>
          <TextField
            label="Eyebrow Text"
            value={c.about?.eyebrow}
            onChange={(v) => update("about.eyebrow", v)}
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="Title (main)"
              value={c.about?.title}
              onChange={(v) => update("about.title", v)}
            />
            <TextField
              label="Title (accent color)"
              value={c.about?.titleAccent}
              onChange={(v) => update("about.titleAccent", v)}
            />
          </div>
          <TextField
            label="Paragraph 1"
            value={c.about?.paragraph1}
            onChange={(v) => update("about.paragraph1", v)}
            multiline
          />
          <TextField
            label="Paragraph 2"
            value={c.about?.paragraph2}
            onChange={(v) => update("about.paragraph2", v)}
            multiline
          />
          <TextField
            label="Tags (comma separated)"
            value={c.about?.tags?.join(", ")}
            onChange={(v) =>
              update(
                "about.tags",
                v.split(",").map((t) => t.trim()).filter(Boolean)
              )
            }
          />
          <div>
            <label className="block text-sm font-body text-gray-300 mb-2">
              Service Cards
            </label>
            {c.about?.cards?.map((card, i) => (
              <div
                key={i}
                className="p-4 bg-black/20 border border-white/10 rounded space-y-2 mb-3"
              >
                <input
                  type="text"
                  value={card.name}
                  onChange={(e) =>
                    update(`about.cards.${i}.name`, e.target.value)
                  }
                  placeholder="Card Name"
                  className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <textarea
                  value={card.desc}
                  onChange={(e) =>
                    update(`about.cards.${i}.desc`, e.target.value)
                  }
                  placeholder="Description"
                  rows={2}
                  className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
                />
              </div>
            ))}
          </div>
        </Section>

        {/* Products */}
        <Section title="Product Catalog">
          <ToggleField
            label="Show the product catalog on the public website"
            checked={c.catalog?.enabled !== false}
            onChange={(v) => update("catalog.enabled", v)}
          />
          <TextField
            label="Catalog Eyebrow"
            value={c.catalog?.eyebrow}
            onChange={(v) => update("catalog.eyebrow", v)}
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="Catalog Title"
              value={c.catalog?.title}
              onChange={(v) => update("catalog.title", v)}
            />
            <TextField
              label="Catalog Title Accent"
              value={c.catalog?.titleAccent}
              onChange={(v) => update("catalog.titleAccent", v)}
            />
          </div>
          <TextField
            label="Catalog Description"
            value={c.catalog?.description}
            onChange={(v) => update("catalog.description", v)}
            multiline
          />
          <TextField
            label="Download Button Text"
            value={c.catalog?.downloadLabel}
            onChange={(v) => update("catalog.downloadLabel", v)}
          />
          <div>
            <label className="block text-sm font-body text-gray-300 mb-2">
              Catalog Products
            </label>
            {c.products?.items?.map((item, i) => (
              <div
                key={i}
                className="p-4 bg-black/20 border border-white/10 rounded space-y-3 mb-3"
              >
                <ToggleField
                  label="Publish this product"
                  checked={item.visible !== false}
                  onChange={(v) => update(`products.items.${i}.visible`, v)}
                />
                <ImageUploader
                  label={`Product ${i + 1} Image`}
                  value={item.image}
                  onChange={(v) => update(`products.items.${i}.image`, v)}
                />
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) =>
                    update(`products.items.${i}.name`, e.target.value)
                  }
                  placeholder="Product Name"
                  className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <textarea
                  value={item.desc}
                  onChange={(e) =>
                    update(`products.items.${i}.desc`, e.target.value)
                  }
                  placeholder="Description"
                  rows={2}
                  className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
                />
                <DocumentUploader
                  label="Product Specification Sheet (PDF)"
                  value={item.specSheetUrl}
                  onChange={(v) => update(`products.items.${i}.specSheetUrl`, v)}
                />
                <TextField
                  label="Download Link Text"
                  value={item.specSheetLabel || c.catalog?.downloadLabel}
                  onChange={(v) => update(`products.items.${i}.specSheetLabel`, v)}
                />
              </div>
            ))}
          </div>
        </Section>

        {/* Specifications */}
        <Section title="Technical Specifications">
          <TextField
            label="Eyebrow Text"
            value={c.specs?.eyebrow}
            onChange={(v) => update("specs.eyebrow", v)}
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="Title (main)"
              value={c.specs?.title}
              onChange={(v) => update("specs.title", v)}
            />
            <TextField
              label="Title (accent color)"
              value={c.specs?.titleAccent}
              onChange={(v) => update("specs.titleAccent", v)}
            />
          </div>
          <TextField
            label="Description"
            value={c.specs?.description}
            onChange={(v) => update("specs.description", v)}
            multiline
          />
          <div>
            <label className="block text-sm font-body text-gray-300 mb-2">
              Size Guide
            </label>
            {c.specs?.sizes?.map((s, i) => (
              <div key={i} className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={s.size}
                  onChange={(e) =>
                    update(`specs.sizes.${i}.size`, e.target.value)
                  }
                  placeholder="Size (e.g. 8mm)"
                  className="w-24 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <input
                  type="text"
                  value={s.use}
                  onChange={(e) =>
                    update(`specs.sizes.${i}.use`, e.target.value)
                  }
                  placeholder="Typical use / application"
                  className="flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="block text-sm font-body text-gray-300 mb-2">
              Chemical Composition
            </label>
            {c.specs?.chemical?.map((row, i) => (
              <div key={i} className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={row.property}
                  onChange={(e) =>
                    update(`specs.chemical.${i}.property`, e.target.value)
                  }
                  placeholder="Property"
                  className="flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <input
                  type="text"
                  value={row.value}
                  onChange={(e) =>
                    update(`specs.chemical.${i}.value`, e.target.value)
                  }
                  placeholder="Value"
                  className="w-40 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="block text-sm font-body text-gray-300 mb-2">
              Mechanical Properties
            </label>
            {c.specs?.mechanical?.map((row, i) => (
              <div key={i} className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={row.property}
                  onChange={(e) =>
                    update(`specs.mechanical.${i}.property`, e.target.value)
                  }
                  placeholder="Property"
                  className="flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <input
                  type="text"
                  value={row.value}
                  onChange={(e) =>
                    update(`specs.mechanical.${i}.value`, e.target.value)
                  }
                  placeholder="Value"
                  className="w-40 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            ))}
          </div>
        </Section>

        {/* Testimonials */}
        <Section title="Testimonials / Reviews">
          <TextField
            label="Eyebrow Text"
            value={c.testimonials?.eyebrow}
            onChange={(v) => update("testimonials.eyebrow", v)}
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="Title (main)"
              value={c.testimonials?.title}
              onChange={(v) => update("testimonials.title", v)}
            />
            <TextField
              label="Title (accent color)"
              value={c.testimonials?.titleAccent}
              onChange={(v) => update("testimonials.titleAccent", v)}
            />
          </div>
          <div>
            <label className="block text-sm font-body text-gray-300 mb-2">
              Reviews
            </label>
            {c.testimonials?.items?.map((item, i) => (
              <div
                key={i}
                className="p-4 bg-black/20 border border-white/10 rounded space-y-2 mb-3"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) =>
                      update(`testimonials.items.${i}.name`, e.target.value)
                    }
                    placeholder="Customer Name"
                    className="flex-1 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={item.rating}
                    onChange={(e) =>
                      update(
                        `testimonials.items.${i}.rating`,
                        parseInt(e.target.value) || 5
                      )
                    }
                    placeholder="Rating"
                    className="w-20 px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <input
                  type="text"
                  value={item.location}
                  onChange={(e) =>
                    update(
                      `testimonials.items.${i}.location`,
                      e.target.value
                    )
                  }
                  placeholder="Location"
                  className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <textarea
                  value={item.text}
                  onChange={(e) =>
                    update(`testimonials.items.${i}.text`, e.target.value)
                  }
                  placeholder="Review text"
                  rows={3}
                  className="w-full px-3 py-2 bg-black/30 border border-white/10 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
                />
              </div>
            ))}
          </div>
        </Section>

        {/* Clients */}
        <Section title="Clients / Trusted By">
          <TextField
            label="Eyebrow Text"
            value={c.clients?.eyebrow}
            onChange={(v) => update("clients.eyebrow", v)}
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label="Title (main)"
              value={c.clients?.title}
              onChange={(v) => update("clients.title", v)}
            />
            <TextField
              label="Title (accent color)"
              value={c.clients?.titleAccent}
              onChange={(v) => update("clients.titleAccent", v)}
            />
          </div>
          <TextField
            label="Description"
            value={c.clients?.description}
            onChange={(v) => update("clients.description", v)}
            multiline
          />
          <div>
            <label className="block text-sm font-body text-gray-300 mb-2">
              Client Logos (upload logos to show in this section)
            </label>
            {c.clients?.logos?.map((logo, i) => (
              <div key={i} className="mb-3">
                <ImageUploader
                  label={`Client Logo ${i + 1}`}
                  value={logo}
                  onChange={(v) => update(`clients.logos.${i}`, v)}
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                update("clients.logos", [
                  ...(c.clients?.logos || []),
                  "",
                ])
              }
              className="px-4 py-2 bg-white/10 text-white text-sm rounded hover:bg-white/20 transition-colors"
            >
              + Add Client Logo
            </button>
          </div>
        </Section>

        {/* Quote Requests Inbox */}
        <Section title="Quote Requests Inbox" defaultOpen>
          <p className="text-xs text-gray-500">
            Every message sent through the contact form is saved here, even when
            email delivery is unavailable.
          </p>
          <QuoteRequests />
        </Section>

        {/* Customer Review Approvals */}
        <Section title="Customer Review Approvals" defaultOpen>
          <p className="text-xs text-gray-500">
            Reviews submitted through the website appear here first. Approve a
            review to show it on the public site.
          </p>
          <ReviewApprovals />
        </Section>

        {/* WhatsApp */}
        <Section title="WhatsApp Chat Button">
          <p className="text-xs text-gray-500 mb-4">
            Add your WhatsApp number to show a floating chat button on your
            website. Use international format without + (e.g. 2348012345678).
          </p>
          <TextField
            label="WhatsApp Phone Number"
            value={c.whatsapp?.phoneNumber}
            onChange={(v) => update("whatsapp.phoneNumber", v)}
          />
          <TextField
            label="Default Message"
            value={c.whatsapp?.message}
            onChange={(v) => update("whatsapp.message", v)}
            multiline
          />
        </Section>

        {/* Contact */}
        <Section title="Contact Section">
          <TextField
            label="Eyebrow Text"
            value={c.contact?.eyebrow}
            onChange={(v) => update("contact.eyebrow", v)}
          />
          <TextField
            label="Title"
            value={c.contact?.title}
            onChange={(v) => update("contact.title", v)}
          />
          <TextField
            label="Description"
            value={c.contact?.description}
            onChange={(v) => update("contact.description", v)}
            multiline
          />
          <TextField
            label="Phone Number"
            value={c.contact?.phone}
            onChange={(v) => update("contact.phone", v)}
          />
          <TextField
            label="Email Address"
            value={c.contact?.email}
            onChange={(v) => update("contact.email", v)}
          />
          <TextField
            label="Address"
            value={c.contact?.address}
            onChange={(v) => update("contact.address", v)}
          />
          <TextField
            label="Business Hours"
            value={c.contact?.hours}
            onChange={(v) => update("contact.hours", v)}
          />
          <TextField
            label="Submit Button Text"
            value={c.contact?.buttonText}
            onChange={(v) => update("contact.buttonText", v)}
          />
          <ColorField
            label="Contact Section Background Color"
            value={c.contact?.backgroundColor}
            onChange={(v) => update("contact.backgroundColor", v)}
          />
        </Section>

        {/* Form Notifications */}
        <Section title="Form Notifications" defaultOpen>
          <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded space-y-3">
            <p className="text-sm text-blue-300 font-body">
              Contact form submissions are emailed to this address. Use any
              Gmail or other email account. Leave blank to use the fallback
              address set on the server.
            </p>
            <TextField
              label="Email address for form submissions"
              value={c.contact?.receiveEmail}
              onChange={(v) => update("contact.receiveEmail", v)}
              placeholder="you@gmail.com"
            />
          </div>
        </Section>

        {/* Footer */}
        <Section title="Footer">
          <TextField
            label="Description"
            value={c.footer?.description}
            onChange={(v) => update("footer.description", v)}
            multiline
          />
          <TextField
            label="Copyright Text"
            value={c.footer?.copyright}
            onChange={(v) => update("footer.copyright", v)}
          />
        </Section>

        <div className="h-20" />
      </div>
    </div>
  );
}

export default AdminPanel;
