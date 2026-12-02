-- Starting set of rule changes, so the feed isn't empty on day one. Each one
-- was researched by hand and is backed by at least two independent sources,
-- one of them official (the same rule the daily job uses). The daily job adds
-- new changes on top of these. Safe to run more than once.

insert into public.regulation_updates (slug, title, summary, region, areas, sources, published_on, effective_on, status)
values
(
  '2026-10-uk-subscription-rules-january-2027',
  'UK subscription rules start on 1 January 2027',
  'New UK rules for auto-renewing subscriptions apply to contracts entered into from 1 January 2027: clear information before sign-up, reminder notices before renewals, cooling-off periods and easier cancelling.',
  'UK',
  '{PAY,LGL}',
  '[
    {"title": "The Consumer Subscription Contracts (Cancellation and Information) Regulations 2026", "url": "https://www.legislation.gov.uk/ukdsi/2026/9780348287912/body", "publisher": "legislation.gov.uk", "official": true},
    {"title": "PM starts roll out of everyday fixes on the cost of living", "url": "https://www.gov.uk/government/news/pm-starts-roll-out-of-everyday-fixes-on-the-cost-of-living-ending-rip-off-discounts-and-subscription-traps", "publisher": "GOV.UK", "official": true},
    {"title": "UK subscription contract rules take effect on January 1, 2027", "url": "https://www.winstontaylor.com/insights/u-k-s-subscription-contract-rules-take-effect-on-january-1-2027-draft-legislation-and-guidance-published", "publisher": "Winston Taylor", "official": false}
  ]'::jsonb,
  '2026-10-19',
  '2027-01-01',
  'published'
),
(
  '2026-09-california-admt-rules-january-2027',
  'California rules on automated decision-making apply from 2027',
  'Businesses covered by the CCPA that use automated decision-making technology to make significant decisions about people, such as jobs, housing, lending or education, must meet new notice, opt-out and access requirements from 1 January 2027.',
  'US',
  '{AIX,PRV}',
  '[
    {"title": "California Finalizes Regulations to Strengthen Consumers'' Privacy", "url": "https://cppa.ca.gov/announcements/2025/20250923.html", "publisher": "California Privacy Protection Agency", "official": true},
    {"title": "CCPA 2025 updated regulations: what''s new, what''s next, and what to do", "url": "https://www.dlapiper.com/en/insights/publications/2025/09/ccpa-2025-updated-regulations", "publisher": "DLA Piper", "official": false}
  ]'::jsonb,
  '2025-09-23',
  '2027-01-01',
  'published'
),
(
  '2026-07-eu-ai-act-high-risk-december-2027',
  'EU AI Act high-risk rules moved to 2 December 2027',
  'The EU''s Digital Omnibus moved the AI Act rules for stand-alone high-risk AI, such as AI used in hiring, education or credit decisions, to 2 December 2027. Most apps aren''t high-risk, but AI features in those areas are.',
  'EU',
  '{AIX}',
  '[
    {"title": "Regulation (EU) 2026/1744 (Digital Omnibus on AI)", "url": "https://eur-lex.europa.eu/eli/reg/2026/1744/oj?locale=en", "publisher": "EUR-Lex", "official": true},
    {"title": "EU AI Omnibus enters into force, amending the AI Act", "url": "https://www.whitecase.com/insight-alert/eu-ai-omnibus-enters-force-amending-ai-act", "publisher": "White & Case", "official": false}
  ]'::jsonb,
  '2026-07-24',
  '2027-12-02',
  'published'
),
(
  '2026-12-eu-ai-act-transparency-rules',
  'EU AI Act: chatbots must say they''re AI, and AI content must be marked',
  'Since 2 August 2026, people must be told when they''re talking to an AI system such as a chatbot, and AI-generated content must carry machine-readable marks. Generative AI systems already on the market had until 2 December 2026 to add the marking.',
  'EU',
  '{AIX,AIS}',
  '[
    {"title": "Transparency obligations under Article 50 of the AI Act", "url": "https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act", "publisher": "European Commission", "official": true},
    {"title": "EU AI Act''s Transparency Rules: What Went Into Effect on 2 August?", "url": "https://www.morganlewis.com/blogs/sourcingatmorganlewis/2026/08/eu-ai-acts-transparency-rules-what-went-into-effect-on-2-august", "publisher": "Morgan Lewis", "official": false}
  ]'::jsonb,
  '2026-12-02',
  '2026-08-02',
  'published'
),
(
  '2026-11-android-developer-verification-global',
  'Android developer verification goes global from January 2027',
  'Google will start rolling out Android developer verification worldwide in January 2027. Apps from developers who haven''t registered won''t install normally on certified Android devices, including apps shared outside Google Play.',
  'Global',
  '{APP}',
  '[
    {"title": "Android developer verification 2027", "url": "https://developer.android.com/blog/posts/android-developer-verification-2027", "publisher": "Google Android", "official": true},
    {"title": "Android''s controversial sideloading rules go global in January", "url": "https://androidauthority.com/android-sideloading-rules-developer-verification-global-3737188", "publisher": "Android Authority", "official": false}
  ]'::jsonb,
  '2026-11-19',
  null,
  'published'
),
(
  '2026-06-eu-withdrawal-button',
  'EU online contracts now need a "withdraw from contract" button',
  'Since 19 June 2026, businesses selling to EU consumers online must offer a clearly labelled, always available withdrawal function so people can cancel within the 14-day withdrawal period as easily as they signed up.',
  'EU',
  '{PAY,LGL}',
  '[
    {"title": "Directive (EU) 2023/2673", "url": "https://eur-lex.europa.eu/eli/dir/2023/2673/oj/eng", "publisher": "EUR-Lex", "official": true},
    {"title": "New mandatory withdrawal button: what online traders need to know", "url": "https://www.hoganlovells.com/en/publications/eu-consumer-protection-law-update-new-mandatory-withdrawal-button-what-online-traders-need-to-know", "publisher": "Hogan Lovells", "official": false}
  ]'::jsonb,
  '2026-06-19',
  '2026-06-19',
  'published'
),
(
  '2026-06-uk-data-complaints-duty',
  'UK: every business handling personal data needs a complaints process',
  'Since 19 June 2026, UK organisations must help people complain about how their personal data is used, for example with an electronic complaints form. The same Act lets some low-risk cookies, like statistics cookies, be set without consent.',
  'UK',
  '{PRV,CKS}',
  '[
    {"title": "New data protection complaints law now in force", "url": "https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2026/06/new-data-protection-complaints-law-now-in-force/", "publisher": "ICO", "official": true},
    {"title": "The Data Use and Access Act 2025: what does it mean for organisations?", "url": "https://ico.org.uk/about-the-ico/what-we-do/legislation-we-cover/data-use-and-access-act-2025/the-data-use-and-access-act-2025-what-does-it-mean-for-organisations", "publisher": "ICO", "official": true},
    {"title": "Data (Use and Access) Act 2025: new statutory rules on handling data protection complaints", "url": "https://cms.law/en/gbr/legal-updates/data-use-and-access-act-2025-new-statutory-rules-on-handling-data-protection-complaints-from-19th-june-2026", "publisher": "CMS", "official": false}
  ]'::jsonb,
  '2026-06-23',
  '2026-06-19',
  'published'
)
on conflict (slug) do nothing;
