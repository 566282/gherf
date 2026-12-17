import { createBrowserRouter, RouteObject, Navigate } from 'react-router-dom';
import { ProtectedRoute } from '@/hooks/ProtectedRoute';
import { UserRole } from '@/types';
import { guestOnlyMiddleware, requireAuthMiddleware } from '@/app/router/middleware';

// Layouts
import { PublicLayout } from '@/app/layouts/PublicLayout';
import { AppLayout } from '@/app/layouts/AppLayout';
import { AdminLayout } from '@/app/layouts/AdminLayout';

// Auth pages
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { SignupPage } from '@/features/auth/pages/SignupPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { VerifyEmailPage } from '@/features/auth/pages/VerifyEmailPage';

// Public pages
import { HomePage } from '@/features/home/pages/HomePage';
import { CmsPublicPage } from '@/features/content/pages/CmsPublicPage';
import { CmsCustomPage } from '@/features/content/pages/CmsCustomPage';
import { UnauthorizedPage } from '@/features/errors/pages/UnauthorizedPage';
import { NotFoundPage } from '@/features/errors/pages/NotFoundPage';
import { SuspensionNoticePage } from '@/features/errors/pages/SuspensionNoticePage';

// Authenticated pages
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage';
import { MerchantDashboardPage } from '@/features/dashboard/pages/MerchantDashboardPage';
import { MerchantKycPage } from '@/features/dashboard/pages/MerchantKycPage';
import { UserOrdersPage } from '@/features/dashboard/pages/UserOrdersPage';
import { CampaignBrowsePage } from '@/features/campaigns/pages/CampaignBrowsePage';
import { CampaignDetailPage } from '@/features/campaigns/pages/CampaignDetailPage';
import { UserTasksPage } from '@/features/rewards/pages/UserTasksPage';
import { RewardHistoryPage } from '@/features/rewards/pages/RewardHistoryPage';
import { GamificationPage } from '@/features/rewards/pages/GamificationPage';
import { ProfilePage } from '@/features/profile/pages/ProfilePage';
import { NotificationHistoryPage } from '@/features/profile/pages/NotificationHistoryPage';
import { TaskOnboardingPage } from '@/features/profile/pages/TaskOnboardingPage';
import { OnboardingMembershipPage } from '@/features/profile/pages/OnboardingMembershipPage';
import { ClassroomHomePage } from '@/features/classroom/pages/ClassroomHomePage';
import { CourseDetailPage } from '@/features/classroom/pages/CourseDetailPage';
import { LearningSessionPage } from '@/features/classroom/pages/LearningSessionPage';
import { MyLearningPage } from '@/features/classroom/pages/MyLearningPage';
import { MyCertificatesPage } from '@/features/classroom/pages/MyCertificatesPage';
import { LearningWalletPage } from '@/features/classroom/pages/LearningWalletPage';
import { CertificateVerificationPage } from '@/features/classroom/pages/CertificateVerificationPage';
import { CareerRoadmapPage } from '@/features/classroom/pages/CareerRoadmapPage';
import { ClassroomRouteGate } from '@/features/classroom/components/ClassroomRouteGate';

// Admin/Campaign Manager pages
import { DashboardAnalyticsPage } from '@/features/admin/pages/DashboardAnalyticsPage';
import { AdManagementPage } from '@/features/admin/pages/AdManagementPage';
import { VideoManagementPage } from '@/features/admin/pages/VideoManagementPage';
import { RewardSettingsPage } from '@/features/admin/pages/RewardSettingsPage';
import { ReferralSettingsPage } from '@/features/admin/pages/ReferralSettingsPage';
import { ReferralOpsPage } from '@/features/admin/pages/ReferralOpsPage';
import { FraudDetectionPage } from '@/features/admin/pages/FraudDetectionPage';
import { ReportsPage } from '@/features/admin/pages/ReportsPage';
import { WalletManagementPage } from '@/features/admin/pages/WalletManagementPage';
import { MembershipPlansPage } from '@/features/admin/pages/MembershipPlansPage';
import { MembershipBenefitsPage } from '@/features/admin/pages/MembershipBenefitsPage';
import { MembershipRulesPage } from '@/features/admin/pages/MembershipRulesPage';
import { MembershipWorkflowPage } from '@/features/admin/pages/MembershipWorkflowPage';
import { RewardMultiplierPage } from '@/features/admin/pages/RewardMultiplierPage';
import { MembershipFeePage } from '@/features/admin/pages/MembershipFeePage';
import { MembershipAnalyticsPage } from '@/features/admin/pages/MembershipAnalyticsPage';
import { SystemSettingsPage } from '@/features/admin/pages/SystemSettingsPage';
import { EmailTemplatesPage } from '@/features/admin/pages/EmailTemplatesPage';
import { NotificationCenterPage } from '@/features/admin/pages/NotificationCenterPage';
import { SupportTicketsPage } from '@/features/admin/pages/SupportTicketsPage';
import { TaskEnginePage } from '@/features/admin/pages/TaskEnginePage';
import { PermissionsPage } from '@/features/admin/pages/PermissionsPage';
import { BusinessDashboardPage } from '@/features/admin/pages/BusinessDashboardPage';
import { CampaignManagementPage } from '@/features/admin/pages/CampaignManagementPage';
import { CampaignEditorPage } from '@/features/admin/pages/CampaignEditorPage';
import { CommunicationSystemPage } from '@/features/admin/pages/CommunicationSystemPage';
import { AnalyticsReportingPage } from '@/features/admin/pages/AnalyticsReportingPage';
import { GamificationAdminPage } from '@/features/admin/pages/GamificationAdminPage';
import { SubmissionReviewPage } from '@/features/admin/pages/SubmissionReviewPage';
import { P2PMerchantControlPage } from '@/features/admin/pages/P2PMerchantControlPage';
import { P2PDisputesPage } from '@/features/admin/pages/P2PDisputesPage';
import { P2PRiskConsolePage } from '@/features/admin/pages/P2PRiskConsolePage';
import { CompliancePoliciesPage } from '@/features/admin/pages/CompliancePoliciesPage';
import { ComplianceDashboardPage } from '@/features/admin/pages/ComplianceDashboardPage';
import { WithdrawalComplianceQueuePage } from '@/features/admin/pages/WithdrawalComplianceQueuePage';
import { AppealsManagementPage } from '@/features/admin/pages/AppealsManagementPage';
import { SocialPlatformsConfigPage } from '@/features/admin/pages/SocialPlatformsConfigPage';
import { SuspensionCasesPage } from '@/features/admin/pages/SuspensionCasesPage';
import { BusinessVerificationQueuePage } from '@/features/admin/pages/BusinessVerificationQueuePage';
import { ClassroomOpsPage } from '@/features/admin/pages/ClassroomOpsPage';
import { ClassroomCatalogPage } from '@/features/admin/pages/ClassroomCatalogPage';
import { ClassroomProvidersPage } from '@/features/admin/pages/ClassroomProvidersPage';
import { ClassroomFraudReviewPage } from '@/features/admin/pages/ClassroomFraudReviewPage';
import { ClassroomAnalyticsPage } from '@/features/admin/pages/ClassroomAnalyticsPage';
import { ClassroomCourseBuilderPage } from '@/features/admin/pages/ClassroomCourseBuilderPage';

// Super Admin pages
import { AdminPanelPage } from '@/features/admin/pages/AdminPanelPage';
import { CmsManagementPage } from '@/features/admin/pages/CmsManagementPage';
import { UsersManagementPage } from '@/features/admin/pages/UsersManagementPage';
import { AuditLogsPage } from '@/features/admin/pages/AuditLogsPage';
import { WithdrawalApprovalPage } from '@/features/admin/pages/WithdrawalApprovalPage';

const routes: RouteObject[] = [
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'benefits', element: <CmsPublicPage pageKey="benefits" /> },
      { path: 'about', element: <CmsPublicPage pageKey="about" /> },
      { path: 'contact', element: <CmsPublicPage pageKey="contact" /> },
      { path: 'news', element: <CmsPublicPage pageKey="news" /> },
      { path: 'announcements', element: <CmsPublicPage pageKey="announcements" /> },
      { path: 'faqs', element: <CmsPublicPage pageKey="faqs" /> },
      { path: 'faq', element: <CmsPublicPage pageKey="faqs" /> },
      { path: 'help-center', element: <CmsPublicPage pageKey="help-center" /> },
      { path: 'privacy-policy', element: <CmsPublicPage pageKey="privacy-policy" /> },
      { path: 'terms', element: <CmsPublicPage pageKey="terms" /> },
      { path: 'blog', element: <CmsPublicPage pageKey="blog" /> },
      { path: 'verify-certificate', element: <CertificateVerificationPage /> },
      { path: 'seo', element: <CmsPublicPage pageKey="seo" /> },
      { path: 'meta-tags', element: <CmsPublicPage pageKey="meta-tags" /> },
      { path: 'open-graph', element: <CmsPublicPage pageKey="open-graph" /> },
      { path: 'sitemap', element: <CmsPublicPage pageKey="sitemap" /> },
      { path: 'robots', element: <CmsPublicPage pageKey="robots" /> },
      { path: 'custom-urls', element: <CmsPublicPage pageKey="custom-urls" /> },
      { path: 'landing-pages', element: <CmsPublicPage pageKey="landing-pages" /> },
      { path: 'advertiser-pages', element: <CmsPublicPage pageKey="advertiser-pages" /> },
      { path: 'membership-plans', element: <CmsPublicPage pageKey="membership-plans" /> },
      { path: 'user-guides', element: <CmsPublicPage pageKey="user-guides" /> },
      { path: 'pages/:slug', element: <CmsCustomPage /> },
      { path: 'login', loader: guestOnlyMiddleware(), element: <LoginPage /> },
      { path: 'signup', loader: guestOnlyMiddleware(), element: <SignupPage /> },
      { path: 'forgot-password', loader: guestOnlyMiddleware(), element: <ForgotPasswordPage /> },
      { path: 'reset-password', loader: guestOnlyMiddleware(), element: <ResetPasswordPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'unauthorized', element: <UnauthorizedPage /> },
      { path: 'suspension', element: <SuspensionNoticePage /> },
    ],
  },

  // Authenticated user routes
  {
    path: '/app',
    loader: requireAuthMiddleware([UserRole.REGISTERED_USER]),
    element: (
      <ProtectedRoute requiredRoles={[UserRole.REGISTERED_USER]}>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'profile', element: <ProfilePage /> },
      { path: 'onboarding', element: <TaskOnboardingPage /> },
      { path: 'onboarding/membership', element: <OnboardingMembershipPage /> },
      { path: 'campaigns', element: <CampaignBrowsePage /> },
      { path: 'campaigns/:id', element: <CampaignDetailPage /> },
      { path: 'tasks', element: <UserTasksPage /> },
      { path: 'wallet', element: <RewardHistoryPage /> },
      { path: 'orders', element: <UserOrdersPage /> },
      { path: 'merchant', element: <MerchantDashboardPage /> },
      { path: 'merchant/kyc', element: <MerchantKycPage /> },
      { path: 'notifications', element: <NotificationHistoryPage /> },
      { path: 'rewards', element: <Navigate to="/app/wallet" replace /> },
      { path: 'gamification', element: <GamificationPage /> },
      {
        path: 'classroom',
        element: (
          <ClassroomRouteGate scope="learner">
            <ClassroomHomePage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom/courses/:id',
        element: (
          <ClassroomRouteGate scope="learner">
            <CourseDetailPage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom/session',
        element: (
          <ClassroomRouteGate scope="learner">
            <LearningSessionPage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom/my-learning',
        element: (
          <ClassroomRouteGate scope="learner">
            <MyLearningPage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom/certificates',
        element: (
          <ClassroomRouteGate scope="learner">
            <MyCertificatesPage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom/wallet',
        element: (
          <ClassroomRouteGate scope="learner">
            <LearningWalletPage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom/roadmap',
        element: (
          <ClassroomRouteGate scope="learner">
            <CareerRoadmapPage />
          </ClassroomRouteGate>
        ),
      },
    ],
  },

  // Advertiser/Campaign Manager routes
  {
    path: '/business',
    loader: requireAuthMiddleware([UserRole.ADVERTISER, UserRole.CAMPAIGN_MANAGER]),
    element: (
      <ProtectedRoute requiredRoles={[UserRole.ADVERTISER, UserRole.CAMPAIGN_MANAGER]}>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <BusinessDashboardPage /> },
      { path: 'profile', element: <ProfilePage /> },
      { path: 'notifications', element: <NotificationHistoryPage /> },
      { path: 'campaigns', element: <CampaignManagementPage /> },
      { path: 'campaigns/new', element: <CampaignEditorPage /> },
      { path: 'campaigns/:id/edit', element: <CampaignEditorPage /> },
      { path: 'submissions/:campaignId', element: <SubmissionReviewPage /> },
      { path: 'communications', element: <CommunicationSystemPage /> },
      { path: 'analytics', element: <AnalyticsReportingPage /> },
    ],
  },

  // Super Admin routes
  {
    path: '/admin',
    loader: requireAuthMiddleware([UserRole.SUPER_ADMIN]),
    element: (
      <ProtectedRoute requiredRoles={[UserRole.SUPER_ADMIN]}>
        <AdminLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <AdminPanelPage /> },
      { path: 'campaigns', element: <CampaignManagementPage /> },
      { path: 'campaigns/new', element: <CampaignEditorPage /> },
      { path: 'campaigns/:id/edit', element: <CampaignEditorPage /> },
      { path: 'dashboard-analytics', element: <DashboardAnalyticsPage /> },
      { path: 'ad-management', element: <AdManagementPage /> },
      { path: 'ad-platform', element: <VideoManagementPage /> },
      { path: 'video-management', element: <Navigate to="/admin/ad-platform" replace /> },
      { path: 'reward-settings', element: <RewardSettingsPage /> },
      { path: 'referral-settings', element: <ReferralSettingsPage /> },
      { path: 'referral-ops', element: <ReferralOpsPage /> },
      { path: 'fraud-detection', element: <FraudDetectionPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'withdrawal-approval', element: <WithdrawalApprovalPage /> },
      { path: 'settings', element: <Navigate to="/admin/withdrawal-approval" replace /> },
      { path: 'wallet', element: <WalletManagementPage /> },
      { path: 'gamification', element: <GamificationAdminPage /> },
      { path: 'communications', element: <CommunicationSystemPage /> },
      { path: 'analytics', element: <AnalyticsReportingPage /> },
      { path: 'membership-plans', element: <MembershipPlansPage /> },
      { path: 'membership-benefits', element: <MembershipBenefitsPage /> },
      { path: 'membership-rules', element: <MembershipRulesPage /> },
      { path: 'membership-workflow', element: <MembershipWorkflowPage /> },
      { path: 'membership-multiplier', element: <RewardMultiplierPage /> },
      { path: 'membership-fees', element: <MembershipFeePage /> },
      { path: 'membership-analytics', element: <MembershipAnalyticsPage /> },
      { path: 'p2p-merchants', element: <P2PMerchantControlPage /> },
      { path: 'p2p-disputes', element: <P2PDisputesPage /> },
      { path: 'p2p-risk', element: <P2PRiskConsolePage /> },
      { path: 'compliance-policies', element: <CompliancePoliciesPage /> },
      { path: 'compliance-dashboard', element: <ComplianceDashboardPage /> },
      { path: 'withdrawal-compliance', element: <WithdrawalComplianceQueuePage /> },
      { path: 'appeals-management', element: <AppealsManagementPage /> },
      { path: 'social-platforms', element: <SocialPlatformsConfigPage /> },
      { path: 'suspension-cases', element: <SuspensionCasesPage /> },
      { path: 'classroom-ops', element: <ClassroomOpsPage /> },
      {
        path: 'classroom-catalog',
        element: (
          <ClassroomRouteGate scope="admin">
            <ClassroomCatalogPage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom-providers',
        element: (
          <ClassroomRouteGate scope="admin">
            <ClassroomProvidersPage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom-fraud-review',
        element: (
          <ClassroomRouteGate scope="admin">
            <ClassroomFraudReviewPage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom-analytics',
        element: (
          <ClassroomRouteGate scope="admin">
            <ClassroomAnalyticsPage />
          </ClassroomRouteGate>
        ),
      },
      {
        path: 'classroom-course-builder',
        element: (
          <ClassroomRouteGate scope="admin">
            <ClassroomCourseBuilderPage />
          </ClassroomRouteGate>
        ),
      },
      { path: 'task-engine', element: <TaskEnginePage /> },
      { path: 'system-settings', element: <SystemSettingsPage /> },
      { path: 'email-templates', element: <EmailTemplatesPage /> },
      { path: 'notification-center', element: <NotificationCenterPage /> },
      { path: 'support-tickets', element: <SupportTicketsPage /> },
      { path: 'permissions', element: <PermissionsPage /> },
      { path: 'cms', element: <CmsManagementPage /> },
      { path: 'users', element: <UsersManagementPage /> },
      { path: 'verification', element: <BusinessVerificationQueuePage /> },
      { path: 'audit-logs', element: <AuditLogsPage /> },
    ],
  },

  // Catch-all
  { path: '*', element: <NotFoundPage /> },
];

export const router = createBrowserRouter(routes);
