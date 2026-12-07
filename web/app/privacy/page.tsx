import type { Metadata } from 'next';
import { PolicyPage } from '@/components/policy-page';

export const metadata: Metadata = { title: 'Privacy Policy | Breezy Piano' };

export default function PrivacyPage() {
  return (
    <PolicyPage title="Privacy Policy">
      <p>This policy explains what Breezy Piano collects, how it is used, and the choices available to you.</p>

      <h2>Information we handle</h2>
      <ul>
        <li><strong>Account details:</strong> When you sign in with Google, we receive your basic account identifier, email address, and profile name. Email sign-in uses your email address.</li>
        <li><strong>Practice and app data:</strong> Songs, saved chords, settings, practice results, chats, and AI memories may be stored in your browser. Practice activity records note events and app actions while the app is open. It does not record practice audio.</li>
        <li><strong>Account sync:</strong> Eligible paid accounts can store selected songs, chats, settings, practice results, and memories through Supabase.</li>
        <li><strong>AI requests:</strong> When you use AI, your request and relevant app context are sent to the configured AI provider. Chat history may be saved in your browser or synced account.</li>
        <li><strong>Voice features:</strong> If enabled, microphone audio is sent to OpenAI for transcription or real-time coaching. Browser speech recognition may use services provided by your browser.</li>
        <li><strong>Spotify:</strong> If you connect Spotify, we store encrypted access tokens and the Spotify track links you save.</li>
        <li><strong>Diagnostics:</strong> We process limited technical events to find errors and keep the app reliable. Production error reports are filtered to remove account identifiers and user content.</li>
      </ul>

      <h2>How we use information</h2>
      <p>We use this information to provide sign-in, sync, piano practice, AI features, Spotify playback, and technical support.</p>
      <p>Google account data is used to create and authenticate your Breezy Piano account. We do not request access to Google Drive or use Google data for advertising.</p>
      <p>We do not sell personal information.</p>

      <h2>Where information is stored and shared</h2>
      <p>Anonymous app data stays in browser storage on your device. It is not encrypted by Breezy Piano, and anyone with access to your browser profile may be able to access it.</p>
      <p>Signed-in data is stored by Supabase. AI requests go to OpenAI or another provider configured for the feature. Spotify data goes to Spotify when you connect or use playback.</p>
      <p>We use Sentry to receive filtered production error reports. Development diagnostic logs are stored locally and are not uploaded in production.</p>

      <h2>Your choices and data deletion</h2>
      <p>You can use the app without signing in, control AI and microphone features in Settings, and disconnect Spotify at any time.</p>
      <p>Clear your browser storage to remove anonymous app data from that browser. Signing out does not delete synced account data. Contact us to request deletion of your account data.</p>
      <p>Your OpenAI API key, when provided, is kept in browser storage and excluded from account sync.</p>
      <p>Depending on your location and applicable law, you may request access, correction, deletion, restriction, or a copy of your personal information. You may also object to some processing or complain to a data protection authority.</p>

      <h2>Retention and changes</h2>
      <p>Browser data remains until you clear it. Account data remains while your account is active, unless you request deletion or we must retain it by law.</p>
      <p>We may update this policy as the app changes. The date above shows when this version was last updated.</p>
    </PolicyPage>
  );
}
