import type { Metadata } from 'next';
import { PolicyPage } from '@/components/policy-page';

export const metadata: Metadata = { title: 'Terms of Service | Breezy Piano' };

export default function TermsPage() {
  return (
    <PolicyPage title="Terms of Service">
      <p>These terms apply when you use Breezy Piano, a piano learning and practice app.</p>

      <h2>Using Breezy Piano</h2>
      <p>Use the app lawfully and keep your sign-in details secure. You are responsible for activity through your account.</p>
      <p>You may use Breezy Piano without an account. Anonymous songs, settings, chats, and practice data stay in your browser. Sign-in enables account sync and backup.</p>

      <h2>Your content</h2>
      <p>You keep ownership of content you create or provide. You allow Breezy Piano to store, process, and transmit that content only to provide the app and its features.</p>
      <p>Do not upload content you have no right to use or share.</p>

      <h2>AI and connected services</h2>
      <p>AI responses may be incomplete or inaccurate. Check generated music and advice before relying on it.</p>
      <p>AI features send the request and relevant app context to the provider selected for that feature. Google, OpenAI, Spotify, and other providers have their own terms and privacy practices.</p>
      <p>Spotify playback requires a Spotify account and may require an eligible Spotify plan.</p>

      <h2>Availability</h2>
      <p>We may change or discontinue features. We provide the app as available and make no guarantee that it will always work without interruption.</p>
      <p>To the extent permitted by law, Breezy Piano is not responsible for indirect or consequential losses arising from use of the app. These terms do not limit rights that cannot be limited under applicable law.</p>

      <h2>Stopping use</h2>
      <p>You can stop using the app at any time. Signing out does not delete account data. See the Privacy Policy to request account data deletion.</p>
    </PolicyPage>
  );
}
