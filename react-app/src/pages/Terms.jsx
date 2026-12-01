import LegalPage, { LegalSection } from '../components/LegalPage.jsx'
import { useTranslation } from 'react-i18next'

export default function Terms() {
  const { t } = useTranslation()
  return (
    <LegalPage
      title={t('navigation.terms')}
      subtitle={t('terms.updated')}
      heroClassName="bg-surface-yellow"
      intro={t('terms.intro')}
      otherPage={{ to: '/privacy', label: t('navigation.privacy') }}
    >
      <LegalSection title={t('terms.1AcceptanceOfTerms')}>
        <p>{t('terms.theseTermsOfServiceTermsConstituteALegally')}</p>
      </LegalSection>

      <LegalSection title={t('terms.2AccountRegistration')}>
        <p>{t('terms.toAccessMostFeaturesOfInkwellYouMust')}</p>
        <p>{t('terms.youMayNotCreateAnAccountOnBehalf')}</p>
      </LegalSection>

      <LegalSection title={t('terms.3ContentYouPost')}>
        <p>{t('terms.youRetainOwnershipOfAllStoriesChaptersReviews')}</p>
        <p>{t('terms.youRepresentAndWarrantThatYourUserContent')}</p>
        <p>{t('terms.weReserveTheRightToRemoveContentThat')}</p>
      </LegalSection>

      <LegalSection title={t('terms.4AuthorsHelpingAuthorsReviewSystem')}>
        <p>{t('terms.inkwellsPriorityQueueMechanismBoostsTheVisibilityOf')}</p>
        <p>{t('terms.reviewsMustRepresentYourGenuineAssessmentOfThe')}</p>
        <p>{t('terms.inkwellReservesTheRightToModifyTheQueue')}</p>
      </LegalSection>

      <LegalSection title={t('terms.5ProhibitedConduct')}>
        <p>{t('terms.youAgreeNotToUseInkwellToHarass')}</p>
      </LegalSection>

      <LegalSection title={t('terms.6CollaborativeFeatures')}>
        <p>{t('terms.inkwellOffersCollaborativeStoryEditingToolsWhenYou')}</p>
      </LegalSection>

      <LegalSection title={t('terms.7Privacy')}>
        <p>{t('terms.yourUseOfInkwellIsAlsoGovernedBy')}</p>
      </LegalSection>

      <LegalSection title={t('terms.8DisclaimersAndLimitationOfLiability')}>
        <p>{t('terms.inkwellIsProvidedAsIsAndAsAvailable')}</p>
        <p>{t('terms.inNoEventShallInkwellBeLiableFor')}</p>
      </LegalSection>

      <LegalSection title={t('terms.9Termination')}>
        <p>{t('terms.youMayDeleteYourAccountAtAnyTime')}</p>
      </LegalSection>

      <LegalSection title={t('terms.10ChangesToTheseTerms')}>
        <p>{t('terms.weMayUpdateTheseTermsFromTimeTo')}</p>
      </LegalSection>
    </LegalPage>
  )
}