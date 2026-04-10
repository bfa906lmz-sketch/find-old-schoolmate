import {
  AppState,
  AuditLog,
  ClassGroup,
  ContactRequest,
  CrossClassLead,
  FounderInvite,
  JoinRequest,
  Membership,
  MessageBoardPost,
  NotificationItem,
  OfficialFeedback,
  RegionNode,
  SchoolTerm,
  User,
} from '../types/domain';
import { DEFAULT_DATA_SOURCE } from '../config/env';
import { maskName } from '../utils/privacy';

const now = '2026-03-31 10:00';

const regionSeeds: Array<{
  provinceId: string;
  provinceName: string;
  cities: Array<{
    cityId: string;
    cityName: string;
    districts: Array<{ districtId: string; districtName: string }>;
  }>;
}> = [
  {
    provinceId: 'p-bj',
    provinceName: '北京市',
    cities: [
      {
        cityId: 'c-bj',
        cityName: '北京市',
        districts: [
          { districtId: 'd-cy-bj', districtName: '朝阳区' },
          { districtId: 'd-hd-bj', districtName: '海淀区' },
          { districtId: 'd-dc-bj', districtName: '东城区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-tj',
    provinceName: '天津市',
    cities: [
      {
        cityId: 'c-tj',
        cityName: '天津市',
        districts: [
          { districtId: 'd-hp-tj', districtName: '和平区' },
          { districtId: 'd-nk-tj', districtName: '南开区' },
          { districtId: 'd-bh-tj', districtName: '滨海新区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-he',
    provinceName: '河北省',
    cities: [
      {
        cityId: 'c-sjz',
        cityName: '石家庄市',
        districts: [
          { districtId: 'd-cq-sjz', districtName: '长安区' },
          { districtId: 'd-qx-sjz', districtName: '桥西区' },
          { districtId: 'd-yh-sjz', districtName: '裕华区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-sx',
    provinceName: '山西省',
    cities: [
      {
        cityId: 'c-ty',
        cityName: '太原市',
        districts: [
          { districtId: 'd-xh-ty', districtName: '小店区' },
          { districtId: 'd-yj-ty', districtName: '迎泽区' },
          { districtId: 'd-wc-ty', districtName: '万柏林区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-nm',
    provinceName: '内蒙古自治区',
    cities: [
      {
        cityId: 'c-hhht',
        cityName: '呼和浩特市',
        districts: [
          { districtId: 'd-xc-hhht', districtName: '新城区' },
          { districtId: 'd-hm-hhht', districtName: '回民区' },
          { districtId: 'd-sq-hhht', districtName: '赛罕区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-ln',
    provinceName: '辽宁省',
    cities: [
      {
        cityId: 'c-sy',
        cityName: '沈阳市',
        districts: [
          { districtId: 'd-hp-sy', districtName: '和平区' },
          { districtId: 'd-shenhe-sy', districtName: '沈河区' },
          { districtId: 'd-hn-sy', districtName: '浑南区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-jl',
    provinceName: '吉林省',
    cities: [
      {
        cityId: 'c-cc',
        cityName: '长春市',
        districts: [
          { districtId: 'd-ng-cc', districtName: '南关区' },
          { districtId: 'd-ky-cc', districtName: '宽城区' },
          { districtId: 'd-cq-cc', districtName: '朝阳区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-hlj',
    provinceName: '黑龙江省',
    cities: [
      {
        cityId: 'c-heb',
        cityName: '哈尔滨市',
        districts: [
          { districtId: 'd-ng-heb', districtName: '南岗区' },
          { districtId: 'd-dl-heb', districtName: '道里区' },
          { districtId: 'd-sf-heb', districtName: '松北区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-sh',
    provinceName: '上海市',
    cities: [
      {
        cityId: 'c-sh',
        cityName: '上海市',
        districts: [
          { districtId: 'd-pd-sh', districtName: '浦东新区' },
          { districtId: 'd-mh-sh', districtName: '闵行区' },
          { districtId: 'd-xh-sh', districtName: '徐汇区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-js',
    provinceName: '江苏省',
    cities: [
      {
        cityId: 'c-nj',
        cityName: '南京市',
        districts: [
          { districtId: 'd-gl-nj', districtName: '鼓楼区' },
          { districtId: 'd-xw-nj', districtName: '玄武区' },
          { districtId: 'd-jn-nj', districtName: '江宁区' },
        ],
      },
      {
        cityId: 'c-sz-js',
        cityName: '苏州市',
        districts: [
          { districtId: 'd-gs-szjs', districtName: '姑苏区' },
          { districtId: 'd-wz-szjs', districtName: '吴中区' },
          { districtId: 'd-gy-szjs', districtName: '工业园区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-zj',
    provinceName: '浙江省',
    cities: [
      {
        cityId: 'c-hz',
        cityName: '杭州市',
        districts: [
          { districtId: 'd-xh-hz', districtName: '西湖区' },
          { districtId: 'd-bg-hz', districtName: '滨江区' },
          { districtId: 'd-yh-hz', districtName: '余杭区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-ah',
    provinceName: '安徽省',
    cities: [
      {
        cityId: 'c-hf',
        cityName: '合肥市',
        districts: [
          { districtId: 'd-sh-hf', districtName: '蜀山区' },
          { districtId: 'd-by-hf', districtName: '包河区' },
          { districtId: 'd-ly-hf', districtName: '庐阳区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-fj',
    provinceName: '福建省',
    cities: [
      {
        cityId: 'c-fz',
        cityName: '福州市',
        districts: [
          { districtId: 'd-gl-fz', districtName: '鼓楼区' },
          { districtId: 'd-tj-fz', districtName: '台江区' },
          { districtId: 'd-cs-fz', districtName: '仓山区' },
        ],
      },
      {
        cityId: 'c-xm',
        cityName: '厦门市',
        districts: [
          { districtId: 'd-sm-xm', districtName: '思明区' },
          { districtId: 'd-hc-xm', districtName: '湖里区' },
          { districtId: 'd-ja-xm', districtName: '集美区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-jx',
    provinceName: '江西省',
    cities: [
      {
        cityId: 'c-nc',
        cityName: '南昌市',
        districts: [
          { districtId: 'd-dh-nc', districtName: '东湖区' },
          { districtId: 'd-xh-nc', districtName: '西湖区' },
          { districtId: 'd-hlj-nc', districtName: '红谷滩区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-sd',
    provinceName: '山东省',
    cities: [
      {
        cityId: 'c-jn',
        cityName: '济南市',
        districts: [
          { districtId: 'd-lx-jn', districtName: '历下区' },
          { districtId: 'd-sz-jn', districtName: '市中区' },
          { districtId: 'd-huaiyin-jn', districtName: '槐荫区' },
        ],
      },
      {
        cityId: 'c-qd',
        cityName: '青岛市',
        districts: [
          { districtId: 'd-sn-qd', districtName: '市南区' },
          { districtId: 'd-lc-qd', districtName: '李沧区' },
          { districtId: 'd-ls-qd', districtName: '崂山区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-ha',
    provinceName: '河南省',
    cities: [
      {
        cityId: 'c-zz',
        cityName: '郑州市',
        districts: [
          { districtId: 'd-js-zz', districtName: '金水区' },
          { districtId: 'd-zg-zz', districtName: '中原区' },
          { districtId: 'd-eg-zz', districtName: '二七区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-hb',
    provinceName: '湖北省',
    cities: [
      {
        cityId: 'c-wh',
        cityName: '武汉市',
        districts: [
          { districtId: 'd-wc-wh', districtName: '武昌区' },
          { districtId: 'd-hk-wh', districtName: '汉口区' },
          { districtId: 'd-hy-wh', districtName: '洪山区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-hn',
    provinceName: '湖南省',
    cities: [
      {
        cityId: 'c-cs',
        cityName: '长沙市',
        districts: [
          { districtId: 'd-yl', districtName: '岳麓区' },
          { districtId: 'd-fr-cs', districtName: '芙蓉区' },
          { districtId: 'd-kg-cs', districtName: '开福区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-gd',
    provinceName: '广东省',
    cities: [
      {
        cityId: 'c-gz',
        cityName: '广州市',
        districts: [
          { districtId: 'd-th-gz', districtName: '天河区' },
          { districtId: 'd-yx-gz', districtName: '越秀区' },
          { districtId: 'd-hz-gz', districtName: '海珠区' },
        ],
      },
      {
        cityId: 'c-sz',
        cityName: '深圳市',
        districts: [
          { districtId: 'd-ns', districtName: '南山区' },
          { districtId: 'd-ft', districtName: '福田区' },
          { districtId: 'd-lh-sz', districtName: '罗湖区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-gx',
    provinceName: '广西壮族自治区',
    cities: [
      {
        cityId: 'c-nn',
        cityName: '南宁市',
        districts: [
          { districtId: 'd-qx-nn', districtName: '青秀区' },
          { districtId: 'd-xc-nn', districtName: '兴宁区' },
          { districtId: 'd-jn-nn', districtName: '江南区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-hi',
    provinceName: '海南省',
    cities: [
      {
        cityId: 'c-haikou',
        cityName: '海口市',
        districts: [
          { districtId: 'd-ml-hk', districtName: '美兰区' },
          { districtId: 'd-lg-hk', districtName: '龙华区' },
          { districtId: 'd-qs-hk', districtName: '琼山区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-cq',
    provinceName: '重庆市',
    cities: [
      {
        cityId: 'c-cq',
        cityName: '重庆市',
        districts: [
          { districtId: 'd-yb-cq', districtName: '渝北区' },
          { districtId: 'd-jb-cq', districtName: '江北区' },
          { districtId: 'd-yy-cq', districtName: '渝中区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-sc',
    provinceName: '四川省',
    cities: [
      {
        cityId: 'c-cd',
        cityName: '成都市',
        districts: [
          { districtId: 'd-wh-cd', districtName: '武侯区' },
          { districtId: 'd-jn-cd', districtName: '锦江区' },
          { districtId: 'd-gx-cd', districtName: '高新区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-gz2',
    provinceName: '贵州省',
    cities: [
      {
        cityId: 'c-gy',
        cityName: '贵阳市',
        districts: [
          { districtId: 'd-gy-yy', districtName: '云岩区' },
          { districtId: 'd-gy-ng', districtName: '南明区' },
          { districtId: 'd-gy-gx', districtName: '观山湖区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-yn',
    provinceName: '云南省',
    cities: [
      {
        cityId: 'c-km',
        cityName: '昆明市',
        districts: [
          { districtId: 'd-wh-km', districtName: '五华区' },
          { districtId: 'd-pd-km', districtName: '盘龙区' },
          { districtId: 'd-xy-km', districtName: '西山区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-xz',
    provinceName: '西藏自治区',
    cities: [
      {
        cityId: 'c-ls',
        cityName: '拉萨市',
        districts: [
          { districtId: 'd-cg-ls', districtName: '城关区' },
          { districtId: 'd-dd-ls', districtName: '堆龙德庆区' },
          { districtId: 'd-dz-ls', districtName: '达孜区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-sn',
    provinceName: '陕西省',
    cities: [
      {
        cityId: 'c-xa',
        cityName: '西安市',
        districts: [
          { districtId: 'd-yt-xa', districtName: '雁塔区' },
          { districtId: 'd-bq-xa', districtName: '碑林区' },
          { districtId: 'd-weiyang-xa', districtName: '未央区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-gs',
    provinceName: '甘肃省',
    cities: [
      {
        cityId: 'c-lz',
        cityName: '兰州市',
        districts: [
          { districtId: 'd-cg-lz', districtName: '城关区' },
          { districtId: 'd-ql-lz', districtName: '七里河区' },
          { districtId: 'd-an-lz', districtName: '安宁区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-qh',
    provinceName: '青海省',
    cities: [
      {
        cityId: 'c-xn',
        cityName: '西宁市',
        districts: [
          { districtId: 'd-cx-xn', districtName: '城西区' },
          { districtId: 'd-cd-xn', districtName: '城东区' },
          { districtId: 'd-cb-xn', districtName: '城北区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-nx',
    provinceName: '宁夏回族自治区',
    cities: [
      {
        cityId: 'c-yc',
        cityName: '银川市',
        districts: [
          { districtId: 'd-jf-yc', districtName: '金凤区' },
          { districtId: 'd-xq-yc', districtName: '兴庆区' },
          { districtId: 'd-xx-yc', districtName: '西夏区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-xj',
    provinceName: '新疆维吾尔自治区',
    cities: [
      {
        cityId: 'c-wlmq',
        cityName: '乌鲁木齐市',
        districts: [
          { districtId: 'd-ts-wlmq', districtName: '天山区' },
          { districtId: 'd-sb-wlmq', districtName: '沙依巴克区' },
          { districtId: 'd-xc-wlmq', districtName: '新市区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-tw',
    provinceName: '台湾省',
    cities: [
      {
        cityId: 'c-tp',
        cityName: '台北市',
        districts: [
          { districtId: 'd-xinyi-tp', districtName: '信义区' },
          { districtId: 'd-daan-tp', districtName: '大安区' },
          { districtId: 'd-zhs-tp', districtName: '中山区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-hk',
    provinceName: '香港特别行政区',
    cities: [
      {
        cityId: 'c-hk',
        cityName: '香港',
        districts: [
          { districtId: 'd-cw-hk', districtName: '中西区' },
          { districtId: 'd-wc-hk', districtName: '湾仔区' },
          { districtId: 'd-st-hk', districtName: '沙田区' },
        ],
      },
    ],
  },
  {
    provinceId: 'p-mo',
    provinceName: '澳门特别行政区',
    cities: [
      {
        cityId: 'c-mo',
        cityName: '澳门',
        districts: [
          { districtId: 'd-hz-mo', districtName: '花地玛堂区' },
          { districtId: 'd-fx-mo', districtName: '风顺堂区' },
          { districtId: 'd-jw-mo', districtName: '嘉模堂区' },
        ],
      },
    ],
  },
];

export const regions: RegionNode[] = regionSeeds.reduce<RegionNode[]>((acc, province) => {
  acc.push({ id: province.provinceId, level: 'province', name: province.provinceName });
  province.cities.forEach((city) => {
    acc.push({ id: city.cityId, parentId: province.provinceId, level: 'city', name: city.cityName });
    city.districts.forEach((district) => {
      acc.push({ id: district.districtId, parentId: city.cityId, level: 'district', name: district.districtName });
    });
  });
  return acc;
}, []);

export const users: User[] = [
  {
    id: 'u-me',
    realName: '赵昭',
    nickname: '昭昭',
    avatar: 'https://dummyimage.com/100x100/d9c5b2/5f4633&text=%E8%B5%B5',
    wechatBound: true,
    phoneBound: false,
    profileInitialized: true,
    intro: '1999 级旧同学发起人',
    lastActiveAt: now,
    classIds: ['c-1999-1'],
    privacy: {
      showAvatar: true,
      showContact: false,
      crossClassScope: 'same_school',
      reviewerAvailable: true,
    },
  },
  {
    id: 'u-liming',
    realName: '李明',
    nickname: '阿明',
    avatar: 'https://dummyimage.com/100x100/cab9aa/5f4633&text=%E6%9D%8E',
    wechatBound: true,
    phoneBound: true,
    profileInitialized: true,
    intro: '还记得操场边那棵大树',
    lastActiveAt: '2026-03-29 18:00',
    classIds: ['c-1999-1'],
    privacy: {
      showAvatar: false,
      showContact: false,
      crossClassScope: 'nearby_years',
      reviewerAvailable: false,
    },
  },
  {
    id: 'u-zhangqiang',
    realName: '张强',
    nickname: '强子',
    avatar: 'https://dummyimage.com/100x100/cdb8a0/5f4633&text=%E5%BC%A0',
    wechatBound: true,
    phoneBound: true,
    profileInitialized: true,
    intro: '同校 2000 级，可接收跨班申请',
    lastActiveAt: '2026-03-30 20:10',
    classIds: ['c-2000-2'],
    privacy: {
      showAvatar: true,
      showContact: true,
      crossClassScope: 'all_verified',
      reviewerAvailable: true,
    },
  },
  {
    id: 'u-chenyan',
    realName: '陈燕',
    nickname: '燕子',
    avatar: 'https://dummyimage.com/100x100/dbc9b4/5f4633&text=%E9%99%88',
    wechatBound: true,
    phoneBound: true,
    profileInitialized: true,
    intro: '审核人，近期在线',
    lastActiveAt: '2026-03-31 08:20',
    classIds: ['c-1999-1'],
    privacy: {
      showAvatar: true,
      showContact: false,
      crossClassScope: 'same_region',
      reviewerAvailable: true,
    },
  },
  {
    id: 'u-wangxiao',
    realName: '王晓',
    nickname: '小晓',
    avatar: 'https://dummyimage.com/100x100/d8c7ba/5f4633&text=%E7%8E%8B',
    wechatBound: false,
    phoneBound: false,
    profileInitialized: false,
    intro: '还在核对是不是当年的 1 班同学',
    lastActiveAt: '2026-03-28 21:00',
    classIds: [],
    privacy: {
      showAvatar: false,
      showContact: false,
      crossClassScope: 'closed',
      reviewerAvailable: false,
    },
  },
];

export const schools: SchoolTerm[] = [
  {
    id: 's-ns-experiment',
    regionId: 'd-ns',
    schoolName: '南山实验学校',
    schoolType: 'middle',
    aliases: ['南实'],
    formerNames: [],
    remark: '九年一贯制，MVP mock 校验通过',
    verifyStatus: 'verified',
    createdBy: 'u-me',
    createdAt: '2026-03-01 12:00',
  },
  {
    id: 's-ns-no1',
    regionId: 'd-ns',
    schoolName: '南山第一中学',
    schoolType: 'high',
    aliases: ['南山一中'],
    formerNames: [],
    remark: '支持按地区 + 学校名模糊搜索',
    verifyStatus: 'verified',
    createdBy: 'u-chenyan',
    createdAt: '2026-03-03 10:00',
  },
];

export const classGroups: ClassGroup[] = [
  {
    id: 'c-1999-1',
    schoolId: 's-ns-experiment',
    regionId: 'd-ns',
    anchorType: 'enrollment',
    anchorYear: 1999,
    classNumber: 1,
    displayName: '1999 年入学 1 班',
    status: 'active',
    memoryHints: ['班主任姓黄', '春游去过世界之窗', '教室在教学楼东侧'],
    verifiedMemberCount: 18,
    founderIds: ['u-me', 'u-chenyan'],
    reviewerIds: ['u-me', 'u-chenyan'],
    createdBy: 'u-me',
    createdAt: '2026-03-04 11:00',
    reviewSlaDays: 2,
  },
  {
    id: 'c-2000-2',
    schoolId: 's-ns-experiment',
    regionId: 'd-ns',
    anchorType: 'graduation',
    anchorYear: 2000,
    classNumber: 2,
    displayName: '2000 年毕业 2 班',
    status: 'active',
    memoryHints: ['体育委员姓张', '广播操比赛拿过奖'],
    verifiedMemberCount: 11,
    founderIds: ['u-zhangqiang'],
    reviewerIds: ['u-zhangqiang'],
    createdBy: 'u-zhangqiang',
    createdAt: '2026-03-06 14:00',
    reviewSlaDays: 7,
  },
  {
    id: 'c-2001-pending',
    schoolId: 's-ns-no1',
    regionId: 'd-ns',
    anchorType: 'enrollment',
    anchorYear: 2001,
    classNumber: 3,
    displayName: '2001 年入学 3 班',
    status: 'pending_activation',
    memoryHints: ['英语老师姓苏', '班歌是《同桌的你》'],
    verifiedMemberCount: 1,
    founderIds: ['u-me'],
    reviewerIds: ['u-me'],
    createdBy: 'u-me',
    createdAt: '2026-03-20 09:20',
    reviewSlaDays: 7,
  },
];

export const memberships: Membership[] = [
  { id: 'm-1', userId: 'u-me', classId: 'c-1999-1', role: 'founder', verifiedStatus: 'verified', joinedAt: '2026-03-04 11:00' },
  { id: 'm-2', userId: 'u-chenyan', classId: 'c-1999-1', role: 'reviewer', verifiedStatus: 'verified', joinedAt: '2026-03-04 11:20' },
  { id: 'm-3', userId: 'u-liming', classId: 'c-1999-1', role: 'member', verifiedStatus: 'verified', joinedAt: '2026-03-07 13:00' },
  { id: 'm-4', userId: 'u-zhangqiang', classId: 'c-2000-2', role: 'founder', verifiedStatus: 'verified', joinedAt: '2026-03-06 14:00' },
];

export const joinRequests: JoinRequest[] = [
  {
    id: 'j-1',
    classId: 'c-1999-1',
    applicantId: 'u-me',
    relationDesc: '我是原班同学，记得班主任姓黄，座位靠窗第二排。',
    materialsText: '可补充毕业照局部截图和同学姓名线索。',
    materialsImages: [],
    status: 'pending',
    approvalCount: 1,
    reviewerIds: ['u-chenyan'],
    createdAt: '2026-03-31 09:40',
    auditTrail: ['已由 陈燕 通过第 1 / 2 次审核', '已提交，等待 2 位有效审核人处理'],
  },
];

export const founderInvites: FounderInvite[] = [
  {
    id: 'fi-1',
    classId: 'c-2001-pending',
    inviterId: 'u-me',
    inviteeName: '王琳',
    inviteeNote: '记得一起参加合唱团，可作为第二创始人确认班级真实性。',
    status: 'pending',
    createdAt: '2026-03-20 09:30',
  },
];

export const posts: MessageBoardPost[] = [
  {
    id: 'p-1',
    classId: 'c-1999-1',
    authorId: 'u-chenyan',
    content: '本周先补齐创始人邀请和审核值班表，留言板只保留找人相关内容。',
    type: 'announcement',
    status: 'visible',
    createdAt: '2026-03-30 19:00',
    replyCount: 2,
  },
  {
    id: 'p-2',
    classId: 'c-1999-1',
    authorId: 'u-liming',
    content: '有人还记得 2001 年春游时和我们同车的隔壁班同学吗？',
    type: 'post',
    status: 'visible',
    createdAt: '2026-03-31 08:30',
    replyCount: 1,
  },
];

export const contactRequests: ContactRequest[] = [
  {
    id: 'cr-1',
    fromUserId: 'u-me',
    toUserId: 'u-zhangqiang',
    sourceClassId: 'c-1999-1',
    relationDesc: '可能是同校合唱队同学，想核对当年活动照片。',
    requestType: 'cross_class',
    status: 'pending',
    createdAt: '2026-03-31 08:50',
  },
];

export const crossClassLeads: CrossClassLead[] = [
  {
    id: 'lead-1',
    targetUserId: 'u-zhangqiang',
    schoolId: 's-ns-experiment',
    regionId: 'd-ns',
    classHint: '2000 年毕业 2 班',
    maskedName: maskName('张强'),
    acceptsCrossClass: true,
    tags: ['同校', '可接收跨班申请'],
  },
  {
    id: 'lead-2',
    targetUserId: 'u-liming',
    schoolId: 's-ns-experiment',
    regionId: 'd-ns',
    classHint: '1999 年入学 1 班',
    maskedName: maskName('李明'),
    acceptsCrossClass: false,
    tags: ['同班成员', '当前关闭跨班申请'],
  },
];

export const notifications: NotificationItem[] = [
  {
    id: 'n-1',
    title: '班级激活仍缺 1 位创始人',
    content: '2001 年入学 3 班仍处于待激活状态，请继续邀请可信的共同创始人。',
    category: 'activation',
    createdAt: '2026-03-31 09:00',
    read: false,
  },
  {
    id: 'n-2',
    title: '入班申请待处理',
    content: '1999 年入学 1 班收到 1 条待审核申请，需两位有效审核人同意。',
    category: 'review',
    createdAt: '2026-03-31 09:45',
    read: false,
  },
  {
    id: 'n-3',
    title: '收到跨班联系申请',
    content: '张_强 可联系线索收到 1 条来自认证成员的跨班申请。',
    category: 'contact',
    createdAt: '2026-03-31 08:55',
    read: true,
  },
];

export const auditLogs: AuditLog[] = [
  {
    id: 'a-1',
    classId: 'c-1999-1',
    operatorId: 'u-chenyan',
    actionType: 'join_request_created',
    targetId: 'j-1',
    detail: '申请提交成功，进入双审核流程。',
    createdAt: '2026-03-31 09:40',
  },
];

export const feedbacks: OfficialFeedback[] = [];

export const initialState: AppState = {
  currentUserId: 'u-me',
  actingRole: 'member',
  selectedRegionId: 'd-ns',
  selectedSchoolId: 's-ns-experiment',
  selectedClassId: 'c-1999-1',
  dataSource: DEFAULT_DATA_SOURCE,
  authSession: {
    loginStatus: 'wechat_logged_in',
    profileStatus: 'ready',
    wechatBound: true,
    phoneBound: false,
    initialized: true,
    lastLoginAt: now,
  },
};
