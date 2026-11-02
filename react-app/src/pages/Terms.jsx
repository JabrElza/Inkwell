import LegalPage, { LegalSection } from '../components/LegalPage.jsx'

export default function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      subtitle="Last updated: January 1, 2025 · Effective immediately upon account creation"
      heroClassName="bg-surface-yellow"
      intro="Welcome to Inkwell. By creating an account or using the Inkwell platform, you agree to these Terms of Service. Please read them carefully. If you do not agree, do not use the platform."
      otherPage={{ to: '/privacy', label: 'Privacy Policy' }}
    >
      <LegalSection title="1. Acceptance of Terms">
        <p>These Terms of Service (“Terms”) constitute a legally binding agreement between you and Inkwell (“we,” “us,” or “our”) governing your use of our website and services. By accessing or using Inkwell, you affirm that you are at least 13 years of age and have the legal capacity to enter into these Terms.</p>
      </LegalSection>

      <LegalSection title="2. Account Registration">
        <p>To access most features of Inkwell, you must create an account. You agree to provide accurate, current, and complete information during registration and to keep that information updated. You are responsible for maintaining the confidentiality of your login credentials and for all activity that occurs under your account.</p>
        <p>You may not create an account on behalf of another person without authorization, impersonate any person or entity, or use a username that is offensive, misleading, or that infringes a third party’s rights.</p>
      </LegalSection>

      <LegalSection title="3. Content You Post">
        <p>You retain ownership of all stories, chapters, reviews, comments, and other content (“User Content”) you submit to Inkwell. By posting User Content, you grant Inkwell a non-exclusive, worldwide, royalty-free license to display, reproduce, and distribute your content on the platform for the purpose of operating and improving the service.</p>
        <p>You represent and warrant that your User Content does not infringe any third-party intellectual property rights; is not defamatory, obscene, or unlawful; does not contain malware or harmful code; and was authored or authorized by you.</p>
        <p>We reserve the right to remove content that violates these Terms or our Community Guidelines, at our sole discretion and without prior notice.</p>
      </LegalSection>

      <LegalSection title="4. Authors Helping Authors — Review System">
        <p>Inkwell’s priority queue mechanism boosts the visibility of stories written by authors who submit reviews of other authors’ work. The following rules apply to this system:</p>
        <p>Reviews must represent your genuine assessment of the work. Coordinated boosting, fake reviews, review trading agreements, and any other attempt to manipulate the priority queue artificially are prohibited and may result in account suspension.</p>
        <p>Inkwell reserves the right to modify the queue algorithm at any time without notice.</p>
      </LegalSection>

      <LegalSection title="5. Prohibited Conduct">
        <p>You agree not to use Inkwell to: harass, threaten, or harm other users; post spam, unsolicited promotional content, or misinformation; circumvent any technical measures we use to protect the platform; scrape or systematically collect data from the platform without written consent; upload content that violates applicable law, including copyright, privacy, or obscenity laws; or use the platform to facilitate illegal activity of any kind.</p>
      </LegalSection>

      <LegalSection title="6. Collaborative Features">
        <p>Inkwell offers collaborative story editing tools. When you invite another user to co-author your story, you grant them editing access to that work. You remain responsible for any content added by your collaborators. Disputes between collaborators are your own to resolve; Inkwell is not a party to collaborative arrangements.</p>
      </LegalSection>

      <LegalSection title="7. Privacy">
        <p>Your use of Inkwell is also governed by our Privacy Policy, which is incorporated into these Terms by reference. By using Inkwell, you consent to the collection and use of your information as described in the Privacy Policy.</p>
      </LegalSection>

      <LegalSection title="8. Disclaimers and Limitation of Liability">
        <p>Inkwell is provided “as is” and “as available.” We do not warrant that the service will be error-free, uninterrupted, or secure. To the fullest extent permitted by law, Inkwell disclaims all warranties, express or implied, including merchantability and fitness for a particular purpose.</p>
        <p>In no event shall Inkwell be liable for indirect, incidental, consequential, or punitive damages arising from your use of the platform, even if advised of the possibility of such damages. Our total liability to you for any claim shall not exceed the greater of $50 or the amount you paid to Inkwell in the twelve months preceding the claim.</p>
      </LegalSection>

      <LegalSection title="9. Termination">
        <p>You may delete your account at any time from your profile settings. We may suspend or terminate your account if you violate these Terms, engage in conduct we reasonably believe is harmful to the community, or for any other reason at our sole discretion. Upon termination, your license to use the platform ends immediately. User Content you have posted may be retained for a period of time as required by law or operational necessity.</p>
      </LegalSection>

      <LegalSection title="10. Changes to These Terms">
        <p>We may update these Terms from time to time. When we do, we will post the updated Terms on this page and update the “Last updated” date above. Continued use of Inkwell after changes take effect constitutes acceptance of the revised Terms.</p>
      </LegalSection>

      <LegalSection title="11. Contact">
        <p>If you have questions about these Terms, please contact us at <span className="font-medium text-foreground">legal@inkwell.example.com</span>.</p>
      </LegalSection>
    </LegalPage>
  )
}