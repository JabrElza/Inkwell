import LegalPage, { LegalSection } from '../components/LegalPage.jsx'

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      subtitle="Last updated: January 1, 2025"
      heroClassName="bg-surface-purple"
      intro="Inkwell respects your privacy. This Privacy Policy explains what information we collect, how we use it, and the choices you have when you use our website and creative writing platform."
      otherPage={{ to: '/terms', label: 'Terms of Service' }}
    >
      <LegalSection title="1. Information We Collect">
        <p>
          <strong className="text-foreground">Account information.</strong>{' '}
          When you register, we collect your name, email address, username, and password (stored as a cryptographic hash). You may optionally provide a profile bio, profile photo, and genre preferences.
        </p>
        <p>
          <strong className="text-foreground">Content and activity.</strong>{' '}
          We collect the stories, chapters, reviews, comments, reading-list entries, messages, and other content you submit. We also record interactions such as stories read, bookmarks, follows, review activity, and progress through chapters so platform features work as expected.
        </p>
        <p>
          <strong className="text-foreground">Technical information.</strong>{' '}
          When you use Inkwell, we may receive your IP address, browser and device type, operating system, referring pages, approximate location, and diagnostic or usage data.
        </p>
      </LegalSection>

      <LegalSection title="2. How We Use Information">
        <p>We use your information to create and maintain your account; publish and display the content you choose to share; provide reading, writing, messaging, and collaboration features; personalize recommendations; calculate priority-queue placement; and send service-related notices.</p>
        <p>We may also use information to keep Inkwell safe, prevent fraud and abuse, respond to support requests, understand how the platform is used, improve our services, and comply with legal obligations.</p>
      </LegalSection>

      <LegalSection title="3. How We Share Information">
        <p>Your public profile, published stories, reviews, comments, and follower activity may be visible to other Inkwell users. Drafts and private messages are not public unless you choose to share a draft with a collaborator or message another user.</p>
        <p>We may share information with service providers that help us host, secure, analyze, and operate Inkwell. These providers may use information only to perform services on our behalf. We may also disclose information when required by law, to protect the rights and safety of users, or as part of a merger, financing, or transfer of the service.</p>
        <p>We do not sell your personal information.</p>
      </LegalSection>

      <LegalSection title="4. Cookies and Similar Technologies">
        <p>Inkwell uses cookies and local storage to keep you signed in, remember preferences such as theme settings, protect account security, and understand basic platform usage. You can control cookies through your browser settings, but disabling them may prevent some features from working.</p>
      </LegalSection>

      <LegalSection title="5. Data Retention and Account Choices">
        <p>We retain account information while your account is active and for as long as needed to provide the service, resolve disputes, enforce agreements, and meet legal requirements. Public content may remain available until you remove it or delete your account.</p>
        <p>You can access and update your profile information at any time from your account settings. You can delete your account from your profile page; upon deletion, we will remove your personal information within 30 days, except where retention is required by law or for legitimate operational purposes (such as fraud prevention records).</p>
      </LegalSection>

      <LegalSection title="6. Your Privacy Rights">
        <p>Depending on where you live, you may have the right to request access to, correction of, deletion of, or a copy of your personal information. You may also have the right to restrict or object to certain processing and to withdraw consent where processing is based on consent.</p>
        <p>To make a privacy request, contact us using the address below. We may need to verify your identity before completing your request.</p>
      </LegalSection>

      <LegalSection title="7. Security">
        <p>We use reasonable administrative, technical, and organizational safeguards designed to protect your information. However, no online service can guarantee complete security. You are responsible for using a strong password and keeping your login credentials confidential.</p>
      </LegalSection>

      <LegalSection title="8. Children’s Privacy">
        <p>Inkwell is not intended for children under 13, and we do not knowingly collect personal information from children under 13. If we learn that such information has been collected, we will take steps to delete it.</p>
      </LegalSection>

      <LegalSection title="9. Changes to This Policy">
        <p>We may update this Privacy Policy from time to time. When we do, we will post the revised policy on this page and update the date above. If changes are material, we may also provide notice through the platform or by email.</p>
      </LegalSection>

      <LegalSection title="10. Contact">
        <p>
          If you have questions or requests regarding this Privacy Policy, contact us at{' '}
          <span className="font-medium text-foreground">privacy@inkwell.example.com</span>.
        </p>
      </LegalSection>
    </LegalPage>
  )
}