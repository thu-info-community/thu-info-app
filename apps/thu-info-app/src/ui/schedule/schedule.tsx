import {FlexGrid} from "../../components/FlexGrid";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {schedulesInSemester} from "../../redux/scheduleData";
import {
	deleteScheduleOccurrences,
	uploadCustomSchedules,
	beginScheduleRequest,
	isLatestScheduleRequest,
} from "../../redux/scheduleOperations";
import {ThemedGestureRefreshControl} from "../../components/themedRefreshControl";
import {
	View,
	Text,
	TouchableOpacity,
	FlatList,
	Platform,
	ToastAndroid,
	Animated,
	Easing,
	Alert,
	ActivityIndicator,
	Pressable,
	ScrollView as RNScrollView,
} from "react-native";
import React, {
	useState,
	useCallback,
	useMemo,
	useEffect,
	useRef,
	useImperativeHandle,
	ElementRef,
} from "react";
import {useDispatch, useSelector, useStore} from "react-redux";
import {
	ScheduleType,
	getWeekFromTime,
} from "@thu-info/lib/src/models/schedule/schedule";
import {helper, State} from "../../redux/store";
import {scheduleFetch} from "../../redux/slices/schedule";
import {ScheduleTimeAxis} from "../../components/schedule/schedule";
import {buildScheduleLayout, ScheduleLayout} from "../../utils/scheduleLayout";
import {minCellWidthForLabels} from "../../utils/textMetrics";
import {computeGridGeometry} from "../../utils/gridGeometry";
import {layoutScale} from "../../utils/fontScale";
import {scaledLineHeight} from "../../utils/scaledText";
import dayjs from "dayjs";
import {getStr} from "../../utils/i18n";
import themes, {Theme} from "../../assets/themes/themes";
import {useColorScheme, useWindowDimensions} from "react-native";
import IconAdd from "../../assets/icons/IconAdd";
import IconConfig from "../../assets/icons/IconConfig";
import IconDown from "../../assets/icons/IconDown";
import IconUpload from "../../assets/icons/IconUpload";
import {BottomPopupTriggerView} from "../../components/views";
import {Snackbar} from "react-native-snackbar";
import {setCalendarConfig} from "../../redux/slices/config";
import {GestureHandlerRootView, ScrollView} from "react-native-gesture-handler";
import {
	CalendarData,
	Semester,
} from "@thu-info/lib/src/models/schedule/calendar";
import {exportScheduleToICS} from "../../utils/calendar";
import {shareFile} from "../../utils/shareFile";
import {
	ScheduleAddModal,
	ScheduleEditParams,
} from "../../components/schedule/scheduleAdd";
import {Choice} from "../../redux/slices/schedule";
import IconTime from "../../assets/icons/IconTime";
import IconBoard from "../../assets/icons/IconBoard";
import IconTrademark from "../../assets/icons/IconTrademark";
import {useResponsive} from "../../utils/useResponsive";
import {useNavigation} from "@react-navigation/native";
import type {RootNav} from "../../components/Root";
import {ScheduleSettings} from "../../components/schedule/settings";

import {
	ScheduleWeekPage,
	ScheduleOccurrence,
	NewScheduleDefaults,
} from "../../components/schedule/scheduleWeekPage";

type SliceRenderData = ScheduleOccurrence;

export {beginTime, endTime} from "../../utils/scheduleLayout";

const SemesterWeekPicker = ({
	calendar,
	setCalendar,
	weekCount,
	week,
	weekNumber,
	onSetWeek,
	done,
}: {
	calendar: CalendarData | undefined;
	setCalendar: (
		payload: Semester & {nextSemesterIndex: number | undefined},
	) => void;
	weekCount: number;
	week: number;
	weekNumber: number;
	onSetWeek: (week: number) => void;
	done: () => void;
}) => {
	const theme = themes(useColorScheme());
	const {fontScale} = useWindowDimensions();
	return (
		<>
			{calendar && (
				<View style={{marginHorizontal: 12}}>
					<TouchableOpacity
						style={{padding: 6}}
						onPress={() => {
							if (calendar) {
								setCalendar({
									...calendar,
									nextSemesterIndex: undefined,
								});
							}
						}}>
						<Text style={{color: theme.colors.text, fontSize: 15}}>
							{calendar.semesterName}
						</Text>
					</TouchableOpacity>
					{calendar.nextSemesterList.map((semester, id) => (
						<TouchableOpacity
							style={{padding: 6}}
							key={semester.semesterId}
							onPress={() => {
								if (calendar) {
									setCalendar({
										...calendar.nextSemesterList[id],
										nextSemesterIndex: id,
									});
								}
							}}>
							<Text style={{color: theme.colors.text, fontSize: 15}}>
								{semester.semesterName}
							</Text>
						</TouchableOpacity>
					))}
				</View>
			)}
			<View
				style={{
					marginHorizontal: 12,
					marginTop: 7,
				}}>
				<FlexGrid>
					{Array.from(new Array(weekCount), (_, k) => k + 1).map(
						(weekButton) => (
							<TouchableOpacity
								style={{
									marginVertical: 4,
									alignItems: "center",
									backgroundColor:
										week === weekButton ? theme.colors.themePurple : undefined,
									borderRadius: 8,
								}}
								onPress={() => {
									onSetWeek(weekButton);
									done();
								}}
								key={weekButton}>
								<Text
									style={{
										fontSize: 18,
										lineHeight: scaledLineHeight(40, fontScale),
										fontWeight:
											week !== weekButton && weekNumber === weekButton
												? "600"
												: "normal",
										color:
											week === weekButton
												? "white"
												: weekNumber === weekButton
													? theme.colors.themePurple
													: theme.colors.fontB1,
									}}>
									{weekButton}
								</Text>
							</TouchableOpacity>
						),
					)}
				</FlexGrid>
			</View>
		</>
	);
};

const Header = React.forwardRef(
	(
		{
			calendar,
			setCalendar,
			onChangeSetOpenConfig,
			onPressAdd,
			onSetWeek,
			onPressUpload,
			uploadingCustomSchedule,
		}: {
			calendar: CalendarData | undefined;
			setCalendar: (
				payload: Semester & {nextSemesterIndex: number | undefined},
			) => void;
			onChangeSetOpenConfig: Function;
			onSetWeek: (week: number) => void;
			onPressAdd: () => void;
			onPressUpload: () => void;
			hasCustomSchedule: boolean;
			uploadingCustomSchedule: boolean;
		},
		ref: React.ForwardedRef<{setWeekNumber: (w: number) => void}>,
	) => {
		const themeName = useColorScheme();
		const theme = themes(themeName);
		const dark = useSelector((s: State) => s.config.darkMode);
		const darkModeHook = dark || themeName === "dark";

		const {firstDay, weekCount, semesterId} = useSelector(
			(s: State) => s.config,
		);
		const semesterType = Number(semesterId[semesterId.length - 1]);

		const current = dayjs();
		const weekNumber = getWeekFromTime(current, firstDay);
		const nowWeek = (() => {
			if (weekNumber > weekCount) {
				return weekCount;
			} else if (weekNumber < 1) {
				return 1;
			} else {
				return weekNumber;
			}
		})();

		const [week, setWeek] = useState(nowWeek);
		const uploadIconScale = useRef(new Animated.Value(1)).current;

		const hasCustomSchedule = false;

		useImperativeHandle(ref, () => {
			return {
				setWeekNumber: (w: number) => {
					setWeek(w);
				},
			};
		}, [setWeek]);

		const insets = useSafeAreaInsets();

		useEffect(() => {
			let animation: Animated.CompositeAnimation | undefined;
			if (hasCustomSchedule && !uploadingCustomSchedule) {
				animation = Animated.loop(
					Animated.sequence([
						Animated.timing(uploadIconScale, {
							toValue: 1.12,
							duration: 800,
							easing: Easing.out(Easing.quad),
							useNativeDriver: true,
						}),
						Animated.timing(uploadIconScale, {
							toValue: 1,
							duration: 800,
							easing: Easing.in(Easing.quad),
							useNativeDriver: true,
						}),
					]),
				);
				animation.start();
			} else {
				uploadIconScale.stopAnimation?.(() => {
					uploadIconScale.setValue(1);
				});
			}
			return () => {
				if (animation) {
					animation.stop();
				}
			};
		}, [hasCustomSchedule, uploadingCustomSchedule, uploadIconScale]);

		return (
			<View
				style={{
					alignItems: "center",
					backgroundColor: theme.colors.contentBackground,
					// 表头上下留白。旧版学期标签独占一行时，那一行本身就是表头与下方
					// 冻结日条之间的视觉间隔；学期并到周次那行后这段间隔消失，表头显得
					// 贴住日条，故在此补回。
					paddingTop: insets.top + 8,
					paddingBottom: 12,
				}}
				key={String(darkModeHook)}>
				<View
					style={{
						width: "100%",
						flexDirection: "row",
						paddingHorizontal: 12,
						gap: 8,
						alignItems: "center",
						justifyContent: "center",
					}}>
					{/* 两侧等权重的可收缩空位把标题居中；它们 basis 为 0，标题放不下时
					    只会压标题、不会把两侧压成负值。 */}
					<View style={{flex: 1, minWidth: 0}} />
					<BottomPopupTriggerView
						style={{flexShrink: 1, minWidth: 0}}
						popupTitle={`${getStr("weekNumPrefix")}${week}${getStr(
							"weekNumSuffix",
						)}`}
						popupContent={(done: () => void) => (
							<SemesterWeekPicker
								calendar={calendar}
								setCalendar={setCalendar}
								weekCount={weekCount}
								week={week}
								weekNumber={weekNumber}
								onSetWeek={onSetWeek}
								done={done}
							/>
						)}
						popupCanFulfill={true}
						popupCancelable={true}
						popupOnFulfilled={() => {}}
						popupOnCancelled={() => {}}>
						{/* 周次和学期放在同一行、同一基线上：大字体下这一行横向有空间时
						    就不再折成两三行（原来学期强制换到周次下面）。 */}
						<View
							style={{
								flexDirection: "row",
								flexWrap: "wrap",
								alignItems: "baseline",
								columnGap: 8,
								rowGap: 2,
							}}>
							<View style={{flexDirection: "row", alignItems: "center"}}>
								<Text
									numberOfLines={2}
									style={{
										fontSize: 18,
										fontWeight: "bold",
										color: theme.colors.fontB1,
									}}>
									{getStr("weekNumPrefix")}
									{week}
									{getStr("weekNumSuffix")}
								</Text>
								<IconDown width={16} height={16} />
							</View>
							<Text
								numberOfLines={2}
								style={{
									fontSize: 12,
									color: theme.colors.fontB2,
								}}>
								{getStr(
									semesterType === 1
										? "autumn"
										: semesterType === 2
											? "spring"
											: semesterType === 3
												? "summer"
												: "winter",
								)}
							</Text>
						</View>
					</BottomPopupTriggerView>
					<View
						style={{
							flex: 1,
							minWidth: 0,
							flexDirection: "row",
							justifyContent: "flex-end",
							gap: 8,
						}}>
						{hasCustomSchedule && (
							<View
								style={{
									flexDirection: "row",
								}}>
								<TouchableOpacity
									onPress={() => onPressUpload()}
									disabled={uploadingCustomSchedule}
									activeOpacity={0.7}>
									<Animated.View
										style={{
											transform: [{scale: uploadIconScale}],
										}}>
										{uploadingCustomSchedule ? (
											<ActivityIndicator
												size="small"
												color={theme.colors.themePurple}
											/>
										) : (
											<IconUpload width={24} height={24} />
										)}
									</Animated.View>
								</TouchableOpacity>
							</View>
						)}
						<View style={{flexShrink: 0}}>
							<TouchableOpacity
								accessibilityRole="button"
								accessibilityLabel={getStr("scheduleSettings")}
								onPress={() => onChangeSetOpenConfig()}>
								<IconConfig width={24} height={24} />
							</TouchableOpacity>
						</View>
						<View style={{flexShrink: 0}}>
							<TouchableOpacity onPress={onPressAdd}>
								<IconAdd width={24} height={24} />
							</TouchableOpacity>
						</View>
					</View>
				</View>
			</View>
		);
	},
);

/** 单日列宽上限（dp）。再宽一节课的卡片就会显得空旷。 */
export const MAX_UNIT_WIDTH = 96;

/**
 * 冷冻表头：周一…周日 + 日期。
 *
 * 列宽由 `computeGridGeometry` 保证不窄于最宽标签，所以这里的标签正常跟随系统
 * 字体缩放即可，不会再被压小。`align` 决定网格窄于可用宽度时居中显示、还是
 * overflow 时贴左（配合外层横向滚动）。
 */
const FrozenDayStrip = ({
	dayCount,
	unitWidth,
	gridWidth,
	gutterWidth,
	weekdays,
	weekStartOffset,
	firstDay,
	current,
	theme,
	align,
}: {
	dayCount: number;
	unitWidth: number;
	gridWidth: number;
	gutterWidth: number;
	weekdays: string[];
	weekStartOffset: number;
	firstDay: string;
	current: ReturnType<typeof dayjs>;
	theme: Theme;
	align: "center" | "flex-start";
}) => (
	<View
		style={{
			flexDirection: "row",
			minHeight: 40,
			backgroundColor: theme.colors.contentBackground,
		}}>
		<View style={{width: gutterWidth}} />
		<View style={{flex: 1, alignItems: align}}>
			<View style={{flexDirection: "row", width: gridWidth}}>
				{Array.from(new Array(dayCount)).map((_, index) => (
					<View
						style={{
							width: unitWidth,
							padding: 4,
							alignItems: "center",
							justifyContent: "center",
						}}
						key={`frozen-${index + 1}`}>
						<Text
							// 冻结日条的列宽由 minCellWidthForLabels 精确算过，标签必须保持单行
							// eslint-disable-next-line no-restricted-syntax
							numberOfLines={1}
							style={{
								textAlign: "center",
								fontSize: 12,
								color: theme.colors.fontB1,
							}}>
							{weekdays[index + 1]}
						</Text>
						<View
							style={{
								width: 18,
								height: 2,
								borderRadius: 1,
								backgroundColor: dayjs(firstDay)
									.add(weekStartOffset + index, "day")
									.isSame(current, "day")
									? theme.colors.themePurple
									: undefined,
							}}
						/>
						<Text
							// 冻结日条的列宽由 minCellWidthForLabels 精确算过，标签必须保持单行
							// eslint-disable-next-line no-restricted-syntax
							numberOfLines={1}
							style={{
								textAlign: "center",
								fontSize: 9,
								color: theme.colors.fontB1,
							}}>
							{dayjs(firstDay)
								.add(weekStartOffset + index, "day")
								.format("MM/DD")}
						</Text>
					</View>
				))}
			</View>
		</View>
	</View>
);

export const ScheduleScreen = () => {
	const navigation = useNavigation<RootNav>();
	const {isWide} = useResponsive();
	const {fontScale} = useWindowDimensions();
	const [contentWidth, setContentWidth] = useState(0);
	const {baseSchedule, shortenMap} = useSelector((s: State) => s.schedule);
	const {firstDay, weekCount, nextSemesterIndex} = useSelector(
		(s: State) => s.config,
	);
	const dispatch = useDispatch();
	const reduxStore = useStore<State>();

	const [refreshing, setRefreshing] = useState(false);
	const [calendar, setCalendar] = useState<CalendarData | undefined>();

	const requests = useRef({sequence: 0}).current;
	const selectedIndex = useRef(nextSemesterIndex);
	selectedIndex.current = nextSemesterIndex;
	const getSchedule = useCallback(() => {
		const sequence = ++requests.sequence;
		const version = beginScheduleRequest(reduxStore);
		setRefreshing(true);
		return helper
			.getSchedule(nextSemesterIndex)
			.then((result) => {
				if (
					sequence !== requests.sequence ||
					selectedIndex.current !== nextSemesterIndex ||
					!isLatestScheduleRequest(reduxStore, version)
				) {
					return;
				}
				setCalendar(result.calendar);
				const semester =
					nextSemesterIndex === undefined ||
					nextSemesterIndex >= result.calendar.nextSemesterList.length
						? result.calendar
						: result.calendar.nextSemesterList[nextSemesterIndex];
				dispatch(setCalendarConfig({...semester, nextSemesterIndex}));
				dispatch(
					scheduleFetch({
						schedule: result.schedule,
						semesterId: semester.semesterId,
					}),
				);
			})
			.catch((e) => {
				if (
					sequence !== requests.sequence ||
					selectedIndex.current !== nextSemesterIndex ||
					!isLatestScheduleRequest(reduxStore, version)
				) {
					return;
				}
				Snackbar.show({
					text:
						typeof e.message === "string" ? e.message : getStr("networkRetry"),
					duration: Snackbar.LENGTH_SHORT,
				});
			})
			.finally(() => {
				if (sequence === requests.sequence) {
					setRefreshing(false);
				}
			});
	}, [dispatch, nextSemesterIndex, requests, reduxStore]);

	const handleExportICS = async () => {
		if (!calendar) {
			Snackbar.show({
				text: getStr("scheduleExportICS"),
				duration: Snackbar.LENGTH_SHORT,
			});
			return;
		}

		try {
			const semester =
				nextSemesterIndex === undefined ||
				nextSemesterIndex >= calendar.nextSemesterList.length
					? calendar
					: calendar.nextSemesterList[nextSemesterIndex];
			const result = await exportScheduleToICS(
				baseSchedule.map((schedule) => ({
					...schedule,
					name: shortenMap[schedule.localId] ?? schedule.name,
				})),
				semester,
			);

			if (result.success && result.filePath) {
				if (result.method === "download") {
					// Already saved to Downloads
					Snackbar.show({
						text: getStr("scheduleICSDownloaded"),
						duration: Snackbar.LENGTH_LONG,
					});
				} else {
					// Manual share
					const shared = await shareFile({
						title: getStr("scheduleExportICS"),
						url: `file://${result.filePath}`,
						type: "text/calendar",
						filename: semester.semesterName + ".ics",
						subject:
							getStr("scheduleICSFileName") + " - " + semester.semesterName,
					});
					if (!shared) return;

					Snackbar.show({
						text: getStr("scheduleICSGenerated"),
						duration: Snackbar.LENGTH_SHORT,
					});
				}
			} else {
				throw new Error("Export failed");
			}
		} catch {
			Snackbar.show({
				text: getStr("saveFailRetry"),
				duration: Snackbar.LENGTH_SHORT,
			});
		}
	};

	const current = dayjs();
	const weekNumber = getWeekFromTime(current, firstDay);
	const nowWeek = (() => {
		if (weekNumber > weekCount) {
			return weekCount;
		} else if (weekNumber < 1) {
			return 1;
		} else {
			return weekNumber;
		}
	})();
	const themeName = useColorScheme();
	const theme = themes(themeName);
	const dark = useSelector((s: State) => s.config.darkMode);
	const isDarkMode = dark || themeName === "dark";

	const bauhausColors = {
		baseBackground: isDarkMode ? "#1A1918" : "#F8F6F2",
		surface: isDarkMode ? "#2A2927" : "#FDFBF7",
		primaryText: isDarkMode ? "#F0EDE9" : "#2C2A28",
		secondaryText: isDarkMode ? "#C8C5C0" : "#5C5A56",
		location: isDarkMode ? "#A688B8" : "#8B6B9C",
		actionGreen: isDarkMode ? "#7AAC96" : "#5B8C7C",
		deleteAccent: isDarkMode ? "#D88C8C" : "#8FBC8F",
		border: isDarkMode ? "#3A3937" : "rgba(255,255,255,0.8)",
		divider: isDarkMode ? "#3A3937" : "rgba(0,0,0,0.04)",
		focusRing: isDarkMode ? "#FFFFFF" : "#2C2A28",
	};

	const layoutWidth = contentWidth;
	// 仅用 onLayout 得到的实际高度，避免首屏用估错的高度算出过大的 scrollY
	const [tableHeight, setTableHeight] = useState(0);
	// overflow 模式下横向滚动容器内容的定高用（见下面的渲染分支）。
	const [boardHeight, setBoardHeight] = useState(0);
	const heightForCalc = Math.max(0, tableHeight);
	// 按上课时间（8:00-21:45）划分为 13.75 小时（表头已移出，可视区域即 ScrollView 高度，不再减 40）
	const exactHourHeight = heightForCalc / 13.75;
	const heightMode =
		useSelector((s: State) => s.config.scheduleHeightMode) ?? 10;
	const hideWeekend = useSelector((s: State) => s.config.hideWeekend);
	const showOfficialSchedule =
		useSelector((s: State) => s.config.showOfficialSchedule) ?? true;
	const showCustomSchedule =
		useSelector((s: State) => s.config.showCustomSchedule) ?? true;
	// 大系统字体下所有随字号变大的量都要按 layoutScale 放大：时间轴标签、左侧
	// 时间列、以及每一格的行高。行高不放大时，放大的节次号 + 起止时间会挤在
	// 固定行高里互相重叠（横线同一格塞下三行文字），课程卡的行预算也会被压到 0。
	// 放大后网格整体变高、纵向滚动，但每一行都放得下。
	const layoutFactor = layoutScale(fontScale);
	// 每小时高度，根据设置进行缩放
	const useClassPeriods =
		useSelector((s: State) => s.config.scheduleUseClassPeriods) ?? true;
	const periodHeight =
		(heightForCalc / 14) * (1 + heightMode * 0.05) * layoutFactor;
	const hourHeight = exactHourHeight * (1 + heightMode * 0.05) * layoutFactor;
	// 每分钟高度
	const minuteHeight = hourHeight / 60;
	// 左侧时间列宽度和中间纵向时间轴宽度；大系统字体下时间轴标签会变宽变高，
	// 所以按 layoutScale 放大这条固定列，否则标签会撑破它。
	const timeLabelWidth = Math.round(40 * layoutFactor);
	const timeAxisWidth = Math.round(8 * layoutFactor);
	const timeStripVerticalPadding = 12; // 时间条上下留白
	const dayCount = hideWeekend ? 5 : 7;
	// 冷冻表头里最宽的标签决定单日列能缩到多窄。缩不下去时网格改成横向滚动，
	// 而不是把字号压小——大字体下压小就等于看不全。宽屏不封顶时单日列会被拉到
	// 150dp 以上，所以仍封顶在 MAX_UNIT_WIDTH，网格在可用宽度里水平居中。
	const minCellWidth = Math.max(
		minCellWidthForLabels({
			labels: getStr("dayOfWeek").slice(1, 8),
			baseFontSize: 12,
			fontScale,
			cellPadding: 4,
		}),
		minCellWidthForLabels({
			labels: Array.from(new Array(7)).map((_, index) =>
				dayjs(firstDay).add(index, "day").format("MM/DD"),
			),
			baseFontSize: 9,
			fontScale,
			cellPadding: 4,
		}),
	);
	const gridGeometry = computeGridGeometry({
		contentWidth: layoutWidth,
		dayCount,
		maxUnitWidth: MAX_UNIT_WIDTH,
		minCellWidth,
		gutterWidth: timeLabelWidth + timeAxisWidth,
	});
	const unitWidth = gridGeometry.unitWidth;
	const gridWidth = gridGeometry.gridWidth;
	const gridScrollable = gridGeometry.scrollable;
	const enableNewUI = useSelector((s: State) => s.config.scheduleEnableNewUI);

	// 不展示早于 min(用户本学期最早日程开始时间, 8:00)（向下取整到整点）的时间段
	const displayStartHour = (() => {
		const EIGHT_AM_MINUTES = 8 * 60;
		let earliestMinutes: number | null = null;
		baseSchedule.forEach((val) => {
			if (
				(val.type === ScheduleType.CUSTOM && !showCustomSchedule) ||
				(val.type !== ScheduleType.CUSTOM && !showOfficialSchedule)
			) {
				return;
			}
			val.activeTime.base.forEach((slice) => {
				const week = getWeekFromTime(slice.beginTime, firstDay);
				if (week >= 1 && week <= weekCount) {
					const minutes =
						slice.beginTime.hour() * 60 + slice.beginTime.minute();
					if (earliestMinutes === null || minutes < earliestMinutes) {
						earliestMinutes = minutes;
					}
				}
			});
		});
		const effectiveMinutes =
			earliestMinutes !== null
				? Math.min(earliestMinutes, EIGHT_AM_MINUTES)
				: EIGHT_AM_MINUTES;
		return Math.floor(effectiveMinutes / 60);
	})();

	const [uploadingCustomSchedule, setUploadingCustomSchedule] = useState(false);

	const customSchedulesInCurrentSemester = schedulesInSemester(
		baseSchedule.filter((schedule) => schedule.type === ScheduleType.CUSTOM),
		{firstDay, weekCount},
	);

	const hasCustomScheduleInCurrentSemester =
		customSchedulesInCurrentSemester.length > 0;

	const [openConfig, setOpenConfig] = useState(false);
	const [showAddModal, setShowAddModal] = useState(false);
	const [editingParams, setEditingParams] = useState<
		ScheduleEditParams | undefined
	>(undefined);
	const [actionTarget, setActionTarget] = useState<
		ScheduleEditParams | undefined
	>(undefined);
	const [deletingAction, setDeletingAction] = useState(false);

	const themeTransition = useRef(
		new Animated.Value(isDarkMode ? 1 : 0),
	).current;
	const popupAnim = useRef(new Animated.Value(0)).current;

	const popupBaseBackground = themeTransition.interpolate({
		inputRange: [0, 1],
		outputRange: ["#F8F6F2", "#1A1918"],
	});

	const popupSurfaceBackground = themeTransition.interpolate({
		inputRange: [0, 1],
		outputRange: ["#FDFBF7", "#2A2927"],
	});

	useEffect(() => {
		Animated.timing(themeTransition, {
			toValue: isDarkMode ? 1 : 0,
			duration: 300,
			easing: Easing.out(Easing.ease),
			useNativeDriver: false,
		}).start();
	}, [isDarkMode, themeTransition]);

	useEffect(() => {
		if (actionTarget) {
			popupAnim.setValue(0);
			Animated.timing(popupAnim, {
				toValue: 1,
				duration: 200,
				easing: Easing.out(Easing.ease),
				useNativeDriver: true,
			}).start();
		}
	}, [actionTarget, popupAnim]);

	const nullAlias = (str: string | undefined) => {
		if (str === undefined) {
			return true;
		}
		return str.length === 0;
	};

	const isCustomLike = (target: ScheduleEditParams | undefined) =>
		target !== undefined &&
		(target.type === ScheduleType.CUSTOM || target.category === "个人日历");

	const handleHide = async (choice: Choice, label: string) => {
		if (!actionTarget) {
			return;
		}
		if (actionTarget.type === ScheduleType.EXAM) {
			return;
		}
		try {
			setDeletingAction(true);
			await deleteScheduleOccurrences(
				helper,
				reduxStore,
				actionTarget.localId,
				actionTarget,
				choice,
				{firstDay, weekCount},
			);
			setActionTarget(undefined);
			if (Platform.OS === "android") {
				ToastAndroid.showWithGravity(
					`已成功${label}`,
					ToastAndroid.SHORT,
					ToastAndroid.TOP,
				);
			}
		} catch {
			Snackbar.show({
				text: getStr("networkRetry"),
				duration: Snackbar.LENGTH_SHORT,
			});
		} finally {
			setDeletingAction(false);
		}
	};

	const renderDetailContent = () => {
		if (!actionTarget) {
			return null;
		}
		const detailTextColor = bauhausColors.primaryText;
		const detailSecondaryColor = bauhausColors.secondaryText;
		return (
			<View
				style={{
					paddingHorizontal: 16,
					paddingVertical: 12,
				}}>
				<Text
					style={{
						fontSize: 16,
						fontWeight: "600",
						color: detailTextColor,
						marginBottom: 4,
					}}
					numberOfLines={2}>
					{nullAlias(actionTarget.alias)
						? actionTarget.name
						: actionTarget.alias}
				</Text>
				<Text
					style={{
						fontSize: 13,
						color: bauhausColors.location,
						marginBottom: 8,
					}}>
					{actionTarget.location === ""
						? getStr("locationUnset")
						: actionTarget.location}
				</Text>
				<View
					style={{
						flexDirection: "row",
						alignItems: "center",
						marginBottom: 4,
					}}>
					<IconTime height={15} width={15} />
					<Text
						style={{
							marginLeft: 8,
							color: detailSecondaryColor,
							fontSize: 13,
						}}>
						{getStr("dayOfWeek")[actionTarget.dayOfWeek]}
						{(getStr("mark") === "CH" ? "（" : "(") +
							actionTarget.beginTime.format("HH:mm") +
							" ~ " +
							actionTarget.endTime.format("HH:mm") +
							(getStr("mark") === "CH" ? "）" : ")")}
					</Text>
				</View>
				<View
					style={{
						flexDirection: "row",
						alignItems: "center",
						marginBottom: 4,
					}}>
					<IconBoard height={15} width={15} />
					<Text
						style={{
							marginLeft: 8,
							color: detailSecondaryColor,
							fontSize: 13,
						}}>
						{getStr("weekNumPrefix") +
							actionTarget.week +
							getStr("weekNumSuffix")}
					</Text>
				</View>
				{!nullAlias(actionTarget.alias) && (
					<View
						style={{
							flexDirection: "row",
							alignItems: "center",
						}}>
						<IconTrademark height={15} width={15} />
						<Text
							style={{
								marginLeft: 8,
								color: detailSecondaryColor,
								fontSize: 13,
							}}>
							{actionTarget.name}
							{getStr("lp")}
							{getStr("originalName")}
							{getStr("rp")}
						</Text>
					</View>
				)}
			</View>
		);
	};

	const colorList: string[] = theme.colors.courseItemColorList;

	useEffect(() => {
		getSchedule();
		return () => {
			requests.sequence++;
		};
	}, [getSchedule, requests]);

	const handleUploadCustomSchedule = () => {
		if (!hasCustomScheduleInCurrentSemester || uploadingCustomSchedule) {
			return;
		}
		Alert.alert(
			getStr("scheduleUploadCustomTitle"),
			getStr("scheduleUploadCustomMessage"),
			[
				{
					text: getStr("cancel"),
					style: "cancel",
				},
				{
					text: getStr("scheduleUploadCustomConfirm"),
					onPress: async () => {
						setUploadingCustomSchedule(true);
						try {
							await uploadCustomSchedules(helper, reduxStore);
							Snackbar.show({
								text: getStr("scheduleUploadCustomSuccess"),
								duration: Snackbar.LENGTH_SHORT,
							});
							getSchedule();
						} catch {
							Snackbar.show({
								text: getStr("networkRetry"),
								duration: Snackbar.LENGTH_SHORT,
							});
						} finally {
							setUploadingCustomSchedule(false);
						}
					},
				},
			],
		);
	};

	const weekSchedules = useMemo(() => {
		const weekSchedule: SliceRenderData[][] = new Array<SliceRenderData[]>(
			weekCount,
		);

		for (let w = 0; w < weekCount; ++w) {
			weekSchedule[w] = [];
		}

		baseSchedule.forEach((val) => {
			if (
				(val.type === ScheduleType.CUSTOM && !showCustomSchedule) ||
				(val.type !== ScheduleType.CUSTOM && !showOfficialSchedule)
			) {
				return;
			}
			val.activeTime.base.forEach((slice) => {
				const week = getWeekFromTime(slice.beginTime, firstDay);
				// 由于状态异步更新的时间差，在学期切换时，可能存在某个时刻，
				// baseSchedule 的最大周数超过了 weekCount，需要小心
				weekSchedule[week - 1]?.push({
					type: "normal",
					slice,
					schedule: val,
					week: week,
				});
			});
		});

		return weekSchedule;
	}, [
		baseSchedule,
		firstDay,
		weekCount,
		showCustomSchedule,
		showOfficialSchedule,
	]);

	const flatListRef = useRef<FlatList<ScheduleLayout<SliceRenderData>>>(null);
	const headerRef = useRef<ElementRef<typeof Header>>(null);
	const [currentWeekIndex, setCurrentWeekIndex] = useState(nowWeek - 1);
	useEffect(() => {
		if (weekCount > 0 && currentWeekIndex >= weekCount) {
			setCurrentWeekIndex(weekCount - 1);
			headerRef.current?.setWeekNumber(weekCount);
			flatListRef.current?.scrollToIndex({
				index: weekCount - 1,
				animated: false,
			});
		}
	}, [currentWeekIndex, weekCount]);
	const [addDefaults, setAddDefaults] = useState<
		NewScheduleDefaults | undefined
	>(undefined);

	const weekLayouts = useMemo(
		() =>
			weekSchedules.map((entries) =>
				buildScheduleLayout(
					entries.filter((entry) => !hideWeekend || entry.slice.dayOfWeek <= 5),
					{
						classPeriods: useClassPeriods,
						periodHeight,
						cardMinHeight: Math.round(
							(unitWidth < 64 ? 64 : 52) * layoutFactor,
						),
						compactCardHeight: Math.round(28 * layoutFactor),
						minuteHeight,
						startMinute: displayStartHour * 60,
					},
				),
			),
		[
			weekSchedules,
			hideWeekend,
			useClassPeriods,
			periodHeight,
			minuteHeight,
			displayStartHour,
			unitWidth,
			layoutFactor,
		],
	);
	const activeLayout =
		weekLayouts[
			Math.max(0, Math.min(currentWeekIndex, weekLayouts.length - 1))
		];
	const contentHeight = activeLayout?.height ?? 14 * periodHeight;
	const verticalScrollRef = useRef<ElementRef<typeof ScrollView>>(null);
	const verticalOffset = useRef(0);
	useEffect(() => {
		const maxOffset = Math.max(
			0,
			contentHeight + timeStripVerticalPadding * 2 - tableHeight,
		);
		if (verticalOffset.current > maxOffset) {
			verticalOffset.current = maxOffset;
			verticalScrollRef.current?.scrollTo({y: maxOffset, animated: false});
		}
	}, [contentHeight, tableHeight]);

	const renderActionButton = (
		label: string,
		textColor: string,
		backgroundLight: string,
		backgroundDark: string,
		onPress: () => void,
		disabled: boolean = false,
		loading: boolean = false,
	) => (
		<Pressable
			onPress={onPress}
			disabled={disabled}
			style={(state) => {
				const {pressed} = state;
				const focused =
					(state as unknown as {focused?: boolean}).focused ?? false;
				return {
					marginTop: 8,
					paddingVertical: pressed ? 11 : 10,
					paddingHorizontal: 12,
					borderRadius: 4,
					backgroundColor: isDarkMode ? backgroundDark : backgroundLight,
					alignItems: "center",
					justifyContent: "center",
					transform: pressed ? [{translateY: 1}] : [],
					borderWidth: focused ? 2 : 1,
					borderColor: focused ? bauhausColors.focusRing : "transparent",
				};
			}}>
			{loading ? (
				<ActivityIndicator size="small" color={textColor} />
			) : (
				<Text
					style={{
						fontSize: 14,
						fontWeight: "500",
						color: textColor,
					}}>
					{label}
				</Text>
			)}
		</Pressable>
	);

	const openNewSchedule = () => {
		setEditingParams(undefined);
		setShowAddModal(true);
	};
	const openSchedule = (params: ScheduleEditParams) => {
		if (isWide) {
			navigation.navigate("ScheduleDetail", params);
		} else {
			setEditingParams(params);
			setShowAddModal(true);
		}
	};

	// 网格放不下时不再用分页 FlatList 左右切周（会和外层横向滚动抢手势），
	// 改成渲染当前这一周、由表头的周次选择器切周。
	const renderGridBody = () => (
		<View
			style={{
				flexDirection: "row",
				paddingVertical: timeStripVerticalPadding,
			}}>
			<ScheduleTimeAxis
				rows={activeLayout?.rows ?? []}
				height={contentHeight}
				classPeriods={useClassPeriods}
				heightMode={heightMode}
				timeLabelWidth={timeLabelWidth}
				timeAxisWidth={timeAxisWidth}
			/>
			{/* Main content */}
			{gridScrollable ? (
				activeLayout ? (
					<View>
						<ScheduleWeekPage
							layout={activeLayout}
							index={Math.max(0, Math.min(currentWeekIndex, weekCount - 1))}
							gridWidth={gridWidth}
							dayCount={dayCount}
							unitWidth={unitWidth}
							shortenMap={shortenMap}
							colorList={colorList}
							enableNewUI={enableNewUI}
							onAddDefaults={setAddDefaults}
							onAdd={openNewSchedule}
							onOpen={openSchedule}
							onAction={setActionTarget}
						/>
					</View>
				) : null
			) : (
				<View style={{flex: 1, alignItems: "center"}}>
					{/* Schedule content */}
					<FlatList<ScheduleLayout<SliceRenderData>>
						key={gridWidth}
						testID="schedule-weeks"
						ref={flatListRef}
						horizontal={true}
						showsHorizontalScrollIndicator={false}
						style={{width: gridWidth, height: contentHeight}}
						initialNumToRender={3}
						getItemLayout={(_, index) => ({
							length: gridWidth,
							offset: gridWidth * index,
							index: index,
						})}
						data={weekLayouts}
						renderItem={({item, index}) => (
							<ScheduleWeekPage
								layout={item}
								index={index}
								gridWidth={gridWidth}
								dayCount={dayCount}
								unitWidth={unitWidth}
								shortenMap={shortenMap}
								colorList={colorList}
								enableNewUI={enableNewUI}
								onAddDefaults={setAddDefaults}
								onAdd={openNewSchedule}
								onOpen={openSchedule}
								onAction={setActionTarget}
							/>
						)}
						initialScrollIndex={Math.max(
							0,
							Math.min(currentWeekIndex, weekCount - 1),
						)}
						onScroll={({nativeEvent}) => {
							const index = Math.max(
								0,
								Math.min(
									weekCount - 1,
									Math.round(nativeEvent.contentOffset.x / gridWidth),
								),
							);
							setCurrentWeekIndex(index);
							headerRef.current?.setWeekNumber(index + 1);
						}}
						pagingEnabled={true}
					/>
				</View>
			)}
		</View>
	);

	const renderVerticalScroller = () => (
		<ScrollView
			testID="schedule-scroll"
			ref={verticalScrollRef}
			onScroll={({nativeEvent}) => {
				verticalOffset.current = nativeEvent.contentOffset.y;
			}}
			scrollEventThrottle={16}
			style={{flex: 1}}
			onLayout={({nativeEvent}) => {
				setTableHeight(nativeEvent.layout.height);
			}}
			refreshControl={
				<ThemedGestureRefreshControl
					refreshing={refreshing}
					onRefresh={getSchedule}
				/>
			}>
			{renderGridBody()}
		</ScrollView>
	);

	return (
		<View
			testID="schedule-root"
			style={{flex: 1}}
			onLayout={({nativeEvent}) => {
				const width = Math.floor(nativeEvent.layout.width);
				if (width > 0 && width !== contentWidth) {
					setContentWidth(width);
				}
			}}>
			<Header
				ref={headerRef}
				calendar={calendar}
				setCalendar={(payload) => dispatch(setCalendarConfig(payload))}
				onSetWeek={(w: number) => {
					if (gridScrollable) {
						// overflow 模式没有分页 FlatList，直接换当前周并同步表头。
						setCurrentWeekIndex(w - 1);
						headerRef.current?.setWeekNumber(w);
					} else {
						flatListRef.current?.scrollToIndex({
							index: w - 1,
						});
					}
				}}
				onChangeSetOpenConfig={() => {
					setOpenConfig((v) => !v);
				}}
				onPressAdd={() => {
					setEditingParams(undefined);
					setAddDefaults(undefined);
					setShowAddModal(true);
				}}
				onPressUpload={handleUploadCustomSchedule}
				hasCustomSchedule={hasCustomScheduleInCurrentSemester}
				uploadingCustomSchedule={uploadingCustomSchedule}
			/>
			<GestureHandlerRootView
				style={{flex: 1}}
				onLayout={({nativeEvent}) => setBoardHeight(nativeEvent.layout.height)}>
				{/* 冷冻第一行：周一、周二、周三……固定在顶部，垂直滚动时保持可见。拆不出
				    足够列宽（大字体）时，表头 + 网格 + 时间轴一起放进横向滚动里，
				    表头跟着网格横向平移，保持列对齐。 */}
				{gridScrollable ? (
					<ScrollView
						testID="schedule-weeks-scroll"
						horizontal={true}
						showsHorizontalScrollIndicator={true}
						style={{flex: 1}}>
						{/* 高度必须定死：里面那个 flex:1 的纵向滚动器要靠这一列的高度才能撑开，
						    列高度为 auto 时它会塌成 0。 */}
						<View
							style={{
								width: timeLabelWidth + timeAxisWidth + gridWidth,
								height: boardHeight || undefined,
							}}>
							<FrozenDayStrip
								dayCount={dayCount}
								unitWidth={unitWidth}
								gridWidth={gridWidth}
								gutterWidth={timeLabelWidth + timeAxisWidth}
								weekdays={getStr("dayOfWeek")}
								weekStartOffset={currentWeekIndex * 7}
								firstDay={firstDay}
								current={current}
								theme={theme}
								align="flex-start"
							/>
							{renderVerticalScroller()}
						</View>
					</ScrollView>
				) : (
					<>
						<FrozenDayStrip
							dayCount={dayCount}
							unitWidth={unitWidth}
							gridWidth={gridWidth}
							gutterWidth={timeLabelWidth + timeAxisWidth}
							weekdays={getStr("dayOfWeek")}
							weekStartOffset={currentWeekIndex * 7}
							firstDay={firstDay}
							current={current}
							theme={theme}
							align="center"
						/>
						{renderVerticalScroller()}
					</>
				)}
				{openConfig && (
					<ScheduleSettings
						onClose={() => setOpenConfig(false)}
						onManageHidden={() => {
							setOpenConfig(false);
							navigation.navigate("ScheduleHidden");
						}}
						onSync={(isSending) => {
							setOpenConfig(false);
							navigation.navigate("ScheduleSync", {isSending});
						}}
						onExport={() => {
							setOpenConfig(false);
							handleExportICS();
						}}
					/>
				)}
			</GestureHandlerRootView>
			<ScheduleAddModal
				visible={showAddModal}
				initialParams={editingParams}
				defaultDayOfWeek={addDefaults?.dayOfWeek}
				defaultDateIndex={addDefaults?.dateIndex}
				defaultPeriodBegin={addDefaults?.periodBegin}
				defaultPeriodEnd={addDefaults?.periodEnd}
				defaultUseCustomDateTime={addDefaults?.useCustomDateTime}
				defaultBeginHour={addDefaults?.beginHour}
				defaultBeginMinute={addDefaults?.beginMinute}
				defaultEndHour={addDefaults?.endHour}
				defaultEndMinute={addDefaults?.endMinute}
				onClose={() => {
					setShowAddModal(false);
					setEditingParams(undefined);
					setAddDefaults(undefined);
				}}
			/>
			{actionTarget && (
				<View
					style={{
						position: "absolute",
						left: 0,
						right: 0,
						top: 0,
						bottom: 0,
						alignItems: "center",
						justifyContent: "center",
						padding: 16,
					}}>
					<TouchableOpacity
						activeOpacity={1}
						onPress={() => {
							setActionTarget(undefined);
						}}
						style={{
							position: "absolute",
							left: 0,
							right: 0,
							top: 0,
							bottom: 0,
							backgroundColor: "#00000055",
						}}
					/>
					<Animated.View
						style={{
							width: "100%",
							maxWidth: 400,
							maxHeight: "100%",
							borderRadius: 24,
							padding: 18,
							backgroundColor: popupBaseBackground,
							borderWidth: 1,
							borderColor: bauhausColors.border,
							opacity: popupAnim,
							transform: [
								{
									scale: popupAnim.interpolate({
										inputRange: [0, 1],
										outputRange: [0.95, 1],
									}),
								},
								{
									translateY: popupAnim.interpolate({
										inputRange: [0, 1],
										outputRange: [20, 0],
									}),
								},
							],
						}}>
						{/* 卡片高度受屏幕限制；大字体下内容会超出，交给内部滚动，
						    保证「日程详情」的全部内容都可达。 */}
						<RNScrollView
							showsVerticalScrollIndicator={false}
							style={{flexShrink: 1}}>
							<Text
								style={{
									textAlign: "center",
									fontSize: 16,
									fontWeight: "600",
									color: bauhausColors.primaryText,
									marginBottom: 12,
								}}>
								{"日程详情"}
							</Text>
							<Animated.View
								style={{
									backgroundColor: popupSurfaceBackground,
									borderRadius: 16,
									padding: 16,
									borderWidth: 1,
									borderColor: bauhausColors.border,
									marginBottom: 16,
								}}>
								{renderDetailContent()}
							</Animated.View>
							<View>
								{renderActionButton(
									(isCustomLike(actionTarget)
										? getStr("delSchedule")
										: getStr("hideSchedule")) + getStr("once"),
									bauhausColors.actionGreen,
									"rgba(91,140,124,0.10)",
									"rgba(122,172,150,0.16)",
									() => {
										const onceLabel =
											(isCustomLike(actionTarget)
												? getStr("delSchedule")
												: getStr("hideSchedule")) + getStr("once");
										handleHide(Choice.ONCE, onceLabel);
									},
									deletingAction,
									deletingAction && isCustomLike(actionTarget),
								)}
								{!isCustomLike(actionTarget) &&
									renderActionButton(
										getStr("hideSchedule") + getStr("repeatly"),
										bauhausColors.actionGreen,
										"rgba(91,140,124,0.10)",
										"rgba(122,172,150,0.16)",
										() => {
											const repeatLabel =
												getStr("hideSchedule") + getStr("repeatly");
											handleHide(Choice.REPEAT, repeatLabel);
										},
									)}
								{renderActionButton(
									(isCustomLike(actionTarget)
										? getStr("delSchedule")
										: getStr("hideSchedule")) + getStr("allTime"),
									bauhausColors.deleteAccent,
									"rgba(143,188,143,0.10)",
									"rgba(216,140,140,0.16)",
									() => {
										const allLabel =
											(isCustomLike(actionTarget)
												? getStr("delSchedule")
												: getStr("hideSchedule")) + getStr("allTime");
										handleHide(Choice.ALL, allLabel);
									},
									deletingAction,
									deletingAction && isCustomLike(actionTarget),
								)}
							</View>
						</RNScrollView>
					</Animated.View>
				</View>
			)}
		</View>
	);
};
