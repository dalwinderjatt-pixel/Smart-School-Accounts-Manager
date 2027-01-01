import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Cloud, Database, Mail, ArrowLeft } from 'lucide-react';

export default function PrivacyPolicy() {
  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      <div className="flex items-center justify-between border-b border-[#141414] pb-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Legal &amp; Google API Compliance</p>
          <h1 className="font-serif text-3xl italic text-[#141414] mt-1">Privacy Policy</h1>
          <p className="text-xs text-[#141414] opacity-70 mt-1">
            SmartSchool Accounts Manager • Last Updated: January 1, 2027
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#141414] bg-white hover:bg-[#EAE9E4] text-xs font-bold uppercase tracking-widest transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to App</span>
        </Link>
      </div>

      <div className="bg-white border border-[#141414] shadow-[8px_8px_0px_rgba(20,20,20,0.08)] p-6 md:p-8 space-y-6 text-sm leading-relaxed text-[#141414]">
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <h2 className="font-bold uppercase tracking-wider text-xs">1. Overview</h2>
          </div>
          <p className="opacity-85">
            <strong>SmartSchool Accounts Manager</strong> (designed and developed by Mr. Dalwinder Singh) is an offline-first
            accounting and ledger register application for schools. We respect your privacy and are committed to protecting
            your school&apos;s financial records and Google account information.
          </p>
        </section>

        <section className="space-y-2 border-t border-[#141414]/15 pt-5">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-blue-700" />
            <h2 className="font-bold uppercase tracking-wider text-xs">2. Local Accounting Data Storage</h2>
          </div>
          <p className="opacity-85">
            All accounting ledgers, vouchers, cash book entries, receipts, payments, and institution profile details are stored
            locally in your own SQLite database file (<code>school_accounts.db</code>) on your computer or private server. We do
            not collect, sell, rent, or transmit your accounting records to any external advertising or analytics servers.
          </p>
        </section>

        <section className="space-y-2 border-t border-[#141414]/15 pt-5">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-[#4285F4]" />
            <h2 className="font-bold uppercase tracking-wider text-xs">3. Google Sign-In &amp; Google Drive Backup Access</h2>
          </div>
          <p className="opacity-85">
            Connecting Google Drive in Settings is completely optional and is used solely so you can save, list, restore, and
            manage backups of your own database file in your personal Google Drive.
          </p>
          <ul className="list-disc pl-5 space-y-1.5 opacity-85">
            <li>
              <strong>App-Only File Scope (<code>drive.file</code>):</strong> The app only requests permission to access the
              dedicated <em>SmartSchool Accounts Manager Backups</em> folder and backup files created by this app. It cannot
              view, edit, or delete any other personal files in your Google Drive.
            </li>
            <li>
              <strong>Basic Profile Info:</strong> Your Google email address and display name are shown inside Settings solely to
              indicate which Google Drive account is currently connected.
            </li>
            <li>
              <strong>No Persistent Token Storage:</strong> OAuth access tokens for Google Drive are held temporarily in memory
              during your active session and are cleared when you disconnect or close the session.
            </li>
          </ul>
        </section>

        <section className="space-y-2 border-t border-[#141414]/15 pt-5">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-amber-700" />
            <h2 className="font-bold uppercase tracking-wider text-xs">4. Google API Services User Data Policy (Limited Use)</h2>
          </div>
          <p className="opacity-85">
            SmartSchool Accounts Manager&apos;s use and transfer of information received from Google APIs strictly adhere to the{' '}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noreferrer"
              className="underline font-semibold text-blue-700"
            >
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements. Google user data is never transferred to third parties, never used for
            advertising, and never accessed by humans.
          </p>
        </section>

        <section className="space-y-2 border-t border-[#141414]/15 pt-5">
          <h2 className="font-bold uppercase tracking-wider text-xs">5. Data Deletion &amp; Revoking Access</h2>
          <p className="opacity-85">
            You may disconnect your Google Drive account at any time using the <strong>Disconnect</strong> button in Settings,
            delete individual backup files from Settings or directly in Google Drive, or revoke app access from your{' '}
            <a
              href="https://myaccount.google.com/permissions"
              target="_blank"
              rel="noreferrer"
              className="underline font-semibold text-blue-700"
            >
              Google Account Permissions
            </a>{' '}
            page.
          </p>
        </section>

        <section className="space-y-2 border-t border-[#141414]/15 pt-5">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-[#141414]" />
            <h2 className="font-bold uppercase tracking-wider text-xs">6. Contact Information</h2>
          </div>
          <p className="opacity-85">
            For any questions about this Privacy Policy or data handling, contact the developer at{' '}
            <a href="mailto:DalwinderJaTT@gmail.com" className="underline font-semibold">
              DalwinderJaTT@gmail.com
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
