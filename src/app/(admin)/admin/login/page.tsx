"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AdminLoginPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Не удалось войти. Попробуйте ещё раз.");
        return;
      }

      const next = new URLSearchParams(window.location.search).get("next") || "/admin";
      if (/^\/api\/admin\/lead-photos\/[a-f0-9-]{36}$/.test(next)) {
        window.location.assign(next);
      } else {
        router.push(/^\/admin(?:\/[a-zA-Z0-9_-]+)*$/.test(next) ? next : "/admin");
      }
    } catch {
      setError("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0E0E0E] flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="bg-[#1A1A1A] rounded-xl border border-[#333333] p-8">
          <h1 className="text-2xl font-bold text-[#F5F5F5] mb-2 text-center">
            Detailing Place
          </h1>
          <p className="text-[#A0A0A0] text-sm text-center mb-8">
            Панель управления
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="token"
                className="block text-sm text-[#A0A0A0] mb-1"
              >
                Токен доступа
              </label>
              <input
                id="token"
                name="token"
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full bg-[#252525] border border-[#333333] rounded-lg px-4 py-3 text-[#F5F5F5] text-base focus:outline-none focus:border-[#00F0FF] transition-colors"
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "token-error" : undefined}
                required
              />
            </div>

            {error && (
              <p id="token-error" role="alert" className="text-[#FF6B6B] text-sm text-center">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#CCFF00] text-[#0E0E0E] font-semibold rounded-lg py-3 hover:bg-[#b8e600] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? "Вход..." : "Войти"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
