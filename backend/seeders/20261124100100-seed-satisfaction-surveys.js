"use strict";
const { v4: uuidv4 } = require("uuid");

/**
 * Loads the Ministry's two paper questionnaires as version 1 of each survey,
 * and adds the survey permissions (granted to the admin role).
 *
 * Safe to re-run: existing surveys and permissions are left untouched, so edits
 * made later in the survey builder are never overwritten.
 *
 * Definition shape (stored in survey_versions.definition):
 *   { scale, sections: [{ key, title: {am,en}, questions: [...] }] }
 * Question types:
 *   single_choice      options: [{ value, label }]
 *   department_picker  department chosen from the sector hierarchy (or preset by QR code)
 *   rating             1–5 on the shared scale; `short` = short name, `label` = full text
 *   department_rating  rate each listed department 1–5, or "not used"
 *   text               free text, `maxLength`
 */

const t = (am, en) => ({ am, en });
const PREFER_NOT = { value: "prefer_not", label: t("መግለጽ አልፈልግም", "Prefer not to say") };

const scale = {
  min: 1,
  max: 5,
  labels: {
    1: t("በጣም አልረካሁም", "Very dissatisfied"),
    2: t("አልረካሁም", "Dissatisfied"),
    3: t("መካከለኛ", "Neutral"),
    4: t("ረክቻለሁ", "Satisfied"),
    5: t("በጣም ረክቻለሁ", "Very satisfied"),
  },
  // Satisfaction index = share of answers at or above this value
  satisfiedFrom: 4,
};

const choice = (key, label, options) => ({
  key,
  type: "single_choice",
  required: true,
  label,
  options: [...options, PREFER_NOT],
});

const gender = choice("gender", t("ፆታ", "Gender"), [
  { value: "male", label: t("ወንድ", "Male") },
  { value: "female", label: t("ሴት", "Female") },
]);
const education = choice("education", t("የትምህርት ደረጃ", "Education level"), [
  { value: "below_diploma", label: t("ከዲፕሎማ በታች", "Below diploma") },
  { value: "diploma", label: t("ዲፕሎማ", "Diploma") },
  { value: "degree", label: t("ዲግሪ", "Degree") },
  { value: "masters", label: t("ማስተርስ", "Master's") },
  { value: "phd", label: t("ፒ.ኤች.ዲ", "PhD") },
]);
const age = choice("age", t("ዕድሜ", "Age"), [
  { value: "18_30", label: t("18–30", "18–30") },
  { value: "31_40", label: t("31–40", "31–40") },
  { value: "41_50", label: t("41–50", "41–50") },
  { value: "51_plus", label: t("51 እና በላይ", "51 and above") },
]);

const rating = (key, short, label) => ({ key, type: "rating", required: true, inIndex: true, short, label });
const text = (key, label) => ({ key, type: "text", required: false, maxLength: 2000, label });

const ratingSectionTitle = t("ክፍል 2፡ የአገልግሎት አሰጣጥ ግምገማ", "Part 2: Service rating");
const basicSectionTitle = t("ክፍል አንድ፡ መሠረታዊ መረጃ", "Part 1: Basic information");
const openSectionTitle = t("ክፍል 3፡ ክፍት ጥያቄዎች", "Part 3: Open questions");

/* ---------------- Internal (staff) — የውስጥ ተገልጋይ እርካታ መለኪያ መጠይቅ ---------------- */
const internalDefinition = {
  scale,
  overallKey: null, // no single "overall" question: the index is the average across statements
  sections: [
    {
      key: "basic",
      title: basicSectionTitle,
      questions: [
        gender,
        education,
        choice("years_of_service", t("የአገልግሎት ዘመን", "Years of service"), [
          { value: "under_5", label: t("ከ5 ዓመት በታች", "Under 5 years") },
          { value: "6_10", label: t("ከ6 እስከ 10", "6 to 10 years") },
          { value: "11_20", label: t("ከ11 እስከ 20", "11 to 20 years") },
          { value: "over_20", label: t("ከ20 ዓመት በላይ", "Over 20 years") },
        ]),
        choice("position", t("የስራ ድርሻ", "Position"), [
          { value: "expert", label: t("ባለሙያ", "Expert") },
          { value: "team_leader", label: t("ቡድን መሪ", "Team leader") },
          { value: "desk_head", label: t("ዴስክ ኃላፊ", "Desk head") },
          { value: "executive", label: t("ሥራ አስፈፃሚ", "Executive") },
        ]),
        age,
      ],
    },
    {
      key: "rating",
      title: ratingSectionTitle,
      questions: [
        rating("communication", t("ተግባቦት", "Communication"),
          t("በተቋሙ ውስጥ ያለው ተግባቦት ግልጽ እና ግልጽ ነው ብለው ያምናሉ", "Communication within the institution is clear and transparent")),
        rating("leadership_culture", t("የአመራር ባህል", "Leadership"),
          t("የተቋሙ አመራር አዎንታዊ እና አበረታች የስራ ባህልን ያዳብራል", "Leadership builds a positive and encouraging work culture")),
        rating("teamwork", t("ትብብር እና የቡድን ሥራ", "Teamwork"),
          t("ተቋሙ በሠራተኞች መካከል ትብብርን እና የቡድን ሥራን ያበረታታል", "The institution encourages cooperation and teamwork among staff")),
        rating("recognition", t("እውቅና", "Recognition"),
          t("ለተቋሙ ላበረከቱት ስራ ዋጋ እና እውቅና እንደተሰጠዎት ይሰማዎታል", "You feel your contribution is valued and recognised")),
        rating("training", t("የሙያ እድገት እና ስልጠና", "Training and development"),
          t("ተቋሙ በቂ የሙያ እድገት እና የስልጠና እድሎችን ይሰጣል", "The institution provides enough professional development and training")),
        rating("equipment", t("የሥራ መገልገያዎች", "Work equipment"),
          t("የስራ ቦታው ለስራዎ ምቹ እና ተግባራዊ መገልገያዎችን ይሰጣል?", "The workplace provides comfortable and practical equipment for your work")),
        rating("inclusive_environment", t("ደጋፊ የሥራ አካባቢ", "Inclusive environment"),
          t("የስራ አካባቢው ደጋፊ እና ሁሉንም ሰራተኞች ያካተተ እንደሆነ ይሰማዎታል?", "The work environment is supportive and includes all staff")),
        rating("motivation", t("ተነሳሽነት", "Motivation"),
          t("በስራዎ ላይ ጥሩ/የተሻለ ስራ ለመስራት ተነሳሽነት ይሰማዎታል", "You feel motivated to do good / better work")),
        rating("work_life_balance", t("የሥራና የሕይወት ሚዛን", "Work-life balance"),
          t("ተቋሙ የሠራተኞችን የሥራና የሕይወት/የኑሮ ሚዛን (balance) ለመደገፍ የሚያደርገውን ጥረት እንዴት ይገመግሙ", "How do you rate the institution's effort to support work-life balance")),
        rating("workplace_culture", t("አጠቃላይ የሥራ ቦታ ባህል", "Overall workplace culture"),
          t("በተቋሙ ውስጥ ያለውን አጠቃላይ የስራ ቦታ ባህል እንዴት ይመዝኑታል", "How do you rate the overall workplace culture")),
        rating("inter_department_service", t("የሥራ ክፍሎች መስተንግዶ", "Service from other departments"),
          t("በተቋማችን አገልግሎት ፈልገው ወደ ተለያዩ የስራ ክፍሎች ሲሄዱ በሚያገኙት መስተንግዶ ያገኙት እርካታ ሁኔታ",
            "Your satisfaction with the service you get when you go to other departments")),
        {
          key: "department_service",
          type: "department_rating",
          required: false,
          inIndex: false,
          allowNotUsed: true,
          label: t("በብዛት አገልግሎት የሚያገኙባቸውን የሥራ ክፍሎች ይገምግሙ", "Rate the departments you use most"),
          // TODO(decision): confirm the department list (or source it from the sector hierarchy)
          items: [
            { key: "procurement_finance", label: t("ግዥና ፋይናንስ", "Procurement and finance") },
            { key: "human_resources", label: t("ብቃትና ሰው ሀብት", "Human resources") },
            { key: "basic_services", label: t("መሠረታዊ አገልግሎት", "Basic services") },
            { key: "ict", label: t("ICT", "ICT") },
          ],
        },
      ],
    },
    {
      key: "open",
      title: openSectionTitle,
      questions: [
        text("department_service_view", t(
          "እርስዎ በብዛት አገልግሎት በሚያገኙባቸው የሥራ ክፍሎች (ግዥና ፋይናንስ፣ ብቃትና ሰው ሀብት፣ መሠረታዊ አገልግሎት፣ ICT እና ሌሎችም) በአገልግሎት አሰጣጥ በኩል እንዴት ያዩታል?",
          "How do you see the service of the departments you use most (procurement and finance, HR, basic services, ICT and others)?")),
        text("improvement_suggestions", t(
          "ተቋሙ አገልግሎቱን የበለጠ ለማሻሻል ምን ቢያደርግ ይመክራሉ?",
          "What should the institution do to improve its service further?")),
      ],
    },
  ],
};

/* ---------------- External (public) — የውጭ ተገልጋይ እርካታ መለኪያ መጠይቅ ---------------- */
const externalDefinition = {
  scale,
  overallKey: "overall_satisfaction",
  sections: [
    {
      key: "basic",
      title: basicSectionTitle,
      questions: [
        {
          key: "department_visited",
          type: "department_picker",
          required: true,
          label: t("የጎበኙት የአገልግሎት ክፍል", "Department or service you visited"),
        },
        gender,
        education,
        age,
      ],
    },
    {
      key: "rating",
      title: ratingSectionTitle,
      questions: [
        rating("information_clarity", t("የመረጃ ግልጽነት", "Information clarity"),
          t("ስለሚፈልጉት አገልግሎት ቅድመ ሁኔታዎች በቂ እና ግልጽ መረጃ ማግኘትዎ", "You got enough clear information about the requirements for the service")),
        rating("staff_reception", t("የሠራተኞች አቀባበል", "Staff reception"),
          t("አገልግሎት ሰጪ ሠራተኞች በትህትና እና በአክብሮት ማስተናገዳቸው", "Staff served you politely and with respect")),
        rating("service_speed", t("የአገልግሎት ፍጥነት", "Speed of service"),
          t("አገልግሎቱ በተቀመጠለት ስታንዳርድ (በአጭር ጊዜ) መሰጠቱ", "The service was given within its set standard time")),
        rating("fairness_integrity", t("ፍትሃዊነት እና ታማኝነት", "Fairness and integrity"),
          t("አገልግሎቱ ያለ አድልዎ እና ከብልሹ አሠራር በጸዳ መልኩ መሰጠቱ", "The service was given without discrimination or corruption")),
        rating("staff_competence", t("የሠራተኞች ብቃት", "Staff competence"),
          t("ባለሙያዎች ሥራቸውን በቂ እውቀትና ክህሎት ይዘው ማከናወናቸው", "Staff did their work with enough knowledge and skill")),
        rating("waiting_area", t("የአካባቢ ምቹነት", "Waiting area"),
          t("የመጠበቂያ ቦታው ንጽህና፣ ምቹነት እና ለአካል ጉዳተኞች አመቺ መሆኑ", "The waiting area is clean, comfortable and accessible for people with disabilities")),
        rating("complaint_handling", t("የቅሬታ አቀራረብ", "Complaint handling"),
          t("ቅሬታ ቢኖርዎት የሚያቀርቡበት እና መፍትሔ የሚያገኙበት ሥርዓት መኖሩ", "There is a system to raise a complaint and get a solution")),
        rating("overall_satisfaction", t("አጠቃላይ እርካታ", "Overall satisfaction"),
          t("በአጠቃላይ ዛሬ ባገኙት አገልግሎት ምን ያህል ረክተዋል?", "Overall, how satisfied are you with the service you got today?")),
      ],
    },
    {
      key: "open",
      title: openSectionTitle,
      questions: [
        text("strengths", t("በተቋሙ ውስጥ በአገልግሎት አሰጣጥ ላይ በጠንካራ ጎን ያዩት ነገር ምንድን ነው?", "What strengths did you see in the service?")),
        text("problems", t("በአገልግሎት አሰጣጡ ላይ ያጋጠመዎት ችግር ወይም ክፍተት ካለ እባክዎ ይግለጹ።", "Please describe any problem or gap you faced.")),
        text("suggestions", t("ተቋሙ አገልግሎቱን የበለጠ ለማሻሻል ምን ቢያደርግ ይመክራሉ?", "What should the institution do to improve its service?")),
      ],
    },
  ],
};

const SURVEYS = [
  {
    code: "internal_satisfaction",
    audience: "internal",
    title: "Internal satisfaction survey",
    title_am: "የውስጥ ተገልጋይ እርካታ መለኪያ መጠይቅ",
    description:
      "Measures staff satisfaction with the services and work environment of the Ministry, to identify problems and improve them.",
    description_am:
      "የዚህ መጠይቅ ዓላማ በማዕድን ሚኒስቴር የሚሰጡ አገልግሎቶች የውስጥ ተገልጋዮችን አስተያየት መሰረት በማድረግ በአገልግሎት አሰጣጡ ረገድ የሚስተዋሉ ተግዳሮቶችን በመለየትና የመፍትሄ አቅጣጫ በማስቀመጥ አገልግሎቱ የሚሻሻልበትን ሁኔታ ለመፍጠር ነው።",
    definition: internalDefinition,
  },
  {
    code: "external_satisfaction",
    audience: "external",
    title: "External satisfaction survey",
    title_am: "የውጭ ተገልጋይ እርካታ መለኪያ መጠይቅ",
    description:
      "Measures the quality, speed and fairness of the Ministry's service to citizens, to find gaps and improve.",
    description_am:
      "የዚህ መጠይቅ ዋና ዓላማ ተቋማችን የሚሰጠውን አገልግሎት ጥራት፣ ፍጥነት እና ፍትሃዊነት በመገምገም ያሉብንን ክፍተቶች ለይተን ለቀጣይ የተሻለ አገልግሎት ለመስጠት ነው።",
    definition: externalDefinition,
  },
];

const PERMISSIONS = [
  { resource: "survey", action: "manage" }, // create surveys, open/close rounds, QR codes
  { resource: "survey", action: "view_results" }, // results dashboard and exports
];

module.exports = {
  async up(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    const now = new Date();
    try {
      for (const s of SURVEYS) {
        const [existing] = await queryInterface.sequelize.query(
          "SELECT survey_id FROM surveys WHERE code = :code",
          { replacements: { code: s.code }, transaction, type: queryInterface.sequelize.QueryTypes.SELECT },
        );
        if (existing) {
          console.log(`Survey ${s.code} already exists — left unchanged`);
          continue;
        }
        const surveyId = uuidv4();
        await queryInterface.bulkInsert(
          "surveys",
          [{
            survey_id: surveyId,
            code: s.code,
            audience: s.audience,
            title: s.title,
            title_am: s.title_am,
            description: s.description,
            description_am: s.description_am,
            is_active: true,
            created_at: now,
            updated_at: now,
          }],
          { transaction },
        );
        await queryInterface.bulkInsert(
          "survey_versions",
          [{
            version_id: uuidv4(),
            survey_id: surveyId,
            version_number: 1,
            definition: JSON.stringify(s.definition),
            created_at: now,
            updated_at: now,
          }],
          { transaction },
        );
        console.log(`Survey ${s.code} created (version 1)`);
      }

      // Permissions, granted to the admin role
      const [adminRole] = await queryInterface.sequelize.query(
        "SELECT role_id FROM roles WHERE name = 'admin'",
        { transaction, type: queryInterface.sequelize.QueryTypes.SELECT },
      );
      for (const p of PERMISSIONS) {
        let [perm] = await queryInterface.sequelize.query(
          "SELECT permission_id FROM permissions WHERE resource = :resource AND action = :action",
          { replacements: p, transaction, type: queryInterface.sequelize.QueryTypes.SELECT },
        );
        if (!perm) {
          perm = { permission_id: uuidv4() };
          await queryInterface.bulkInsert(
            "permissions",
            [{ permission_id: perm.permission_id, ...p, created_at: now, updated_at: now }],
            { transaction },
          );
        }
        if (adminRole) {
          const [granted] = await queryInterface.sequelize.query(
            "SELECT 1 FROM role_permissions WHERE role_id = :role AND permission_id = :perm",
            {
              replacements: { role: adminRole.role_id, perm: perm.permission_id },
              transaction,
              type: queryInterface.sequelize.QueryTypes.SELECT,
            },
          );
          if (!granted) {
            await queryInterface.bulkInsert(
              "role_permissions",
              [{
                role_permission_id: uuidv4(),
                role_id: adminRole.role_id,
                permission_id: perm.permission_id,
                created_at: now,
                updated_at: now,
              }],
              { transaction },
            );
          }
        }
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    // Removes the seeded surveys only if no round has used them
    await queryInterface.sequelize.query(
      `DELETE FROM surveys s
       WHERE s.code IN ('internal_satisfaction', 'external_satisfaction')
         AND NOT EXISTS (SELECT 1 FROM survey_rounds r WHERE r.survey_id = s.survey_id)`,
    );
  },

  // Used by the unit tests (sequelize-cli only reads up/down)
  SURVEYS,
};
