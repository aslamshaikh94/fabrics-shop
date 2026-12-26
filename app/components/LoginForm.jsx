'use client';
import { useState } from 'react';
import Image from 'next/image';
import { getSupabase } from '../lib/supabase';

export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    const { error } = await getSupabase().auth.signInWithPassword({ email, password });
    if (error) {
      setError(error.message);
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f2f7f2] via-[#fffdf8] to-gold-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg shadow-primary-900/5 border border-gold-100 w-full max-w-sm p-6 sm:p-8">
        <div className="mb-6 text-center">
          <Image
            src="/kapas-textiles-logo.png"
            alt="Kapas Textiles — The Fabric of Excellence"
            width={2172}
            height={724}
            priority
            className="mx-auto mb-4 h-auto w-full max-w-[280px]"
          />
          <h1 className="sr-only">Kapas Textiles</h1>
          <p className="text-sm font-medium text-primary-800">Sign in to your workspace</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="input"
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="input"
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>
          <button type="submit" disabled={loading} className="btn btn-primary w-full mt-2">
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
