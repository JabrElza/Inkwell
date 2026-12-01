import LegalPage, { LegalSection } from '../components/LegalPage.jsx'
import { useTranslation } from 'react-i18next'

export default function Privacy() {
  const { t } = useTranslation()
  return (
    <LegalPage
      title={t('navigation.privacy')}
      subtitle={t('privacy.updated')}
      heroClassName="bg-surface-purple"
      intro={t('privacy.intro')}
      otherPage={{ to: '/terms', label: t('navigation.terms') }}
    >
      <LegalSection title={t('privacy.1InformationWeCollect')}>
        <p>
          <strong className="text-foreground">{t('privacy.accountInformation')}</strong>{' '}{t('privacy.whenYouRegisterWeCollectYourNameEmail')}</p>
        <p>
          <strong className="text-foreground">{t('privacy.contentAndActivity')}</strong>{' '}{t('privacy.weCollectTheStoriesChaptersReviewsCommentsReading')}</p>
        <p>
          <strong className="text-foreground">{t('privacy.technicalInformation')}</strong>{' '}{t('privacy.whenYouUseInkwellWeMayReceiveYour')}</p>
      </LegalSection>

      <LegalSection title={t('privacy.2HowWeUseInformation')}>
        <p>{t('privacy.weUseYourInformationToCreateAndMaintain')}</p>
        <p>{t('privacy.weMayAlsoUseInformationToKeepInkwell')}</p>
      </LegalSection>

      <LegalSection title={t('privacy.3HowWeShareInformation')}>
        <p>{t('privacy.yourPublicProfilePublishedStoriesReviewsCommentsAnd')}</p>
        <p>{t('privacy.weMayShareInformationWithServiceProvidersThat')}</p>
        <p>{t('privacy.weDoNotSellYourPersonalInformation')}</p>
      </LegalSection>

      <LegalSection title={t('privacy.4CookiesAndSimilarTechnologies')}>
        <p>{t('privacy.inkwellUsesCookiesAndLocalStorageToKeep')}</p>
      </LegalSection>

      <LegalSection title={t('privacy.5DataRetentionAndAccountChoices')}>
        <p>{t('privacy.weRetainAccountInformationWhileYourAccountIs')}</p>
        <p>{t('privacy.youCanAccessAndUpdateYourProfileInformation')}</p>
      </LegalSection>

      <LegalSection title={t('privacy.6YourPrivacyRights')}>
        <p>{t('privacy.dependingOnWhereYouLiveYouMayHave')}</p>
        <p>{t('privacy.toMakeAPrivacyRequestContactUsWe')}</p>
      </LegalSection>

      <LegalSection title={t('privacy.7Security')}>
        <p>{t('privacy.weUseReasonableAdministrativeTechnicalAndOrganizationalSafeguards')}</p>
      </LegalSection>

      <LegalSection title={t('privacy.8ChildrensPrivacy')}>
        <p>{t('privacy.inkwellIsNotIntendedForChildrenUnder13')}</p>
      </LegalSection>

      <LegalSection title={t('privacy.9ChangesToThisPolicy')}>
        <p>{t('privacy.weMayUpdateThisPrivacyPolicyFromTime')}</p>
      </LegalSection>
    </LegalPage>
  )
}