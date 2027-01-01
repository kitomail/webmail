"use client";

import { toast } from "@/stores/toast-store";
import { TasksSidebarFilters } from "@/components/calendar/tasks-sidebar-filters";
import { useCalendarPlaceMenu } from "@/components/calendar/calendar-place-menu";
import { MiniCalendar } from "@/components/calendar/mini-calendar";
import { CalendarSidebarPanel } from "@/components/calendar/calendar-sidebar-panel";
import { PendingInvitations } from "@/components/calendar/pending-invitations";
import { cn } from "@/lib/cn";
import type { Calendar } from "@/lib/jmap/types";
import { CalendarSidebarHeader } from "@/components/calendar/calendar-sidebar-header";
import { BIRTHDAY_CALENDAR_ID } from "@/lib/birthday-calendar";
import { sharedCalendarColorKey } from "@/lib/shared-calendar-colors";
import type { CalendarPage } from "@/components/calendar/use-calendar-page";
import { shownErrorText } from "@/lib/error-message";
import { CalendarPartlyClearedError } from "@/stores/calendar/event-removal";
import { KitoDrawerFoot, KitoDrawerHead } from "@/components/layout/kito-drawer-head";
import { buildSettingsPath } from "@/lib/deep-links";
import { KITOMAIL_FEATURES } from "@/lib/kitomail-features";

export function CalendarPageSidebar({ page }: { page: CalendarPage }) {
  const { tasksSurface, appName, t, router, isEmbedded, mvShell, canSubscribe, isNarrow, narrowSidebarOpen, setNarrowSidebarOpen, closeNarrowSidebar, client } = page.shell;
  const { events, selectedDate, updateCalendar, removeCalendar, clearCalendarEvents,
    showWeekNumbers, updateSetting, setSharedCalendarColor, removeSharedCalendarColor,
    taskStore } = page.data;
  const { tasksAppOn, normalizedViewMode } = page.mode;
  const { userEmailsFor } = page.identity;
  const { setShowSubscriptionModal, setEditingSubscription, setSharingCalendarId,
    setDefaultCalendarIdForCreate, setShowCreateCalendar, tMgmt, miniMonth, setMiniMonth } = page.editors;
  const { multiAccountEnabled, accountClients } = page.loading;
  const { handleMiniCalendarSelect } = page.navigation;
  const { openCreateModal } = page.openEditors;
  const { openCreateForView, createLabel } = page.create;
  const { handlePendingRespond, handlePendingOpen } = page.actions;
  const { shownCalendarIds, toggleShownCalendar, allCalendars, hiddenTaskListIds } = page.visible;
  const placeMenu = useCalendarPlaceMenu(page, "sidebar");
  // kitomail (r6p): the phone's drawer, at the window's edge (not in a Pro pane or Mountain View's card).
  const kitoDrawer = isNarrow && !isEmbedded && !mvShell;
  const createFromSidebar = () => { setNarrowSidebarOpen(false); openCreateForView(); };
  // The sidebar's content: beside the views on the full desktop, a drawer below it.
  const body = (
      <div
        className={cn("flex-1 overflow-y-auto overflow-x-hidden", kitoDrawer ? (tasksSurface ? "py-1" : "py-3") : cn("pb-1", tasksSurface ? "pt-1" : "pt-2"))}
        data-kito-drawer-body={kitoDrawer ? "" : undefined}
        {...(kitoDrawer ? {} : placeMenu.area)}
      >
      {tasksSurface ? (
        <TasksSidebarFilters
          tasks={taskStore.tasks}
          hiddenTaskListIds={hiddenTaskListIds}
          filter={taskStore.filter}
          onFilterChange={(filter) => { setNarrowSidebarOpen(false); taskStore.setFilter(filter); }}
        />
      ) : (
      <div className={kitoDrawer ? "px-3" : "px-2 pb-1"}>
      <MiniCalendar
        selectedDate={selectedDate}
        displayMonth={miniMonth}
        onSelectDate={handleMiniCalendarSelect}
        // The mini calendar's arrows page only the mini calendar, as in Outlook,
        // Google and Apple Calendar: look at next month, then pick a day there,
        // without losing the week on screen (pim-p3-4). Picking a day moves the view.
        onChangeMonth={setMiniMonth}
        events={events}
        showWeekNumbers={showWeekNumbers}
        dayMenu={page.details.dayMenu}
      />
      </div>
      )}
      {!tasksSurface && (
        <PendingInvitations userEmailsFor={userEmailsFor} onOpen={handlePendingOpen} onContextMenu={page.details.handleContextMenuEvent} onRespond={handlePendingRespond} />
      )}
      <CalendarSidebarPanel
        outOfSight={isNarrow && !narrowSidebarOpen}
        viewMode={normalizedViewMode}
        // The rail has the Tasks app; the calendar's sidebar needs no way there.
        showTasksEntry={!tasksSurface && !tasksAppOn}
        onOpenTasks={() => { setNarrowSidebarOpen(false); page.mode.setViewMode("tasks"); }}
        calendars={allCalendars}
        selectedCalendarIds={shownCalendarIds}
        onToggleVisibility={toggleShownCalendar}
        onColorChange={client ? (calendarId, color) => {
          if (calendarId === BIRTHDAY_CALENDAR_ID) {
            updateSetting('birthdayCalendarColor', color);
            return;
          }
          // Shared calendars: recolor locally only (the viewer usually
          // can't write the owner's calendar, and it'd recolor it for
          // everyone). Personal calendars write through to the server.
          const cal = allCalendars.find((c) => c.id === calendarId);
          if (cal?.isShared) {
            setSharedCalendarColor(sharedCalendarColorKey(cal), color);
            return;
          }
          updateCalendar(client, calendarId, { color });
        } : undefined}
        onResetColor={(cal) => {
          // Drop the local override. A calendar with a server color goes
          // back to it; one without gets a fresh unused color from the
          // auto-assign effect (so it never reverts to a collision).
          removeSharedCalendarColor(sharedCalendarColorKey(cal));
        }}
        onShareCalendar={KITOMAIL_FEATURES.sharing && client ? (cal) => setSharingCalendarId(cal.id) : undefined}
        onCreateEvent={(cal: Calendar) => {
          setDefaultCalendarIdForCreate(cal.id);
          openCreateModal();
        }}
        onClearCalendar={client ? async (cal: Calendar) => {
          try {
            const count = await clearCalendarEvents(client, cal.id);
            toast.success(tMgmt("events_cleared", { count }));
          } catch (err) {
            // The store rethrows the server's reason (#434).
            toast.error(shownErrorText(err, tMgmt("error_clear")), err instanceof CalendarPartlyClearedError ? tMgmt("events_cleared", { count: err.removed }) : undefined);
          }
        } : undefined}
        onDeleteCalendar={client ? async (cal: Calendar) => {
          try {
            await removeCalendar(client, cal.id);
            toast.success(tMgmt("calendar_deleted"));
          } catch {
            toast.error(tMgmt("error_delete"));
          }
        } : undefined}
        onCreateCalendar={client ? () => setShowCreateCalendar(true) : undefined}
        onSubscribe={canSubscribe ? () => setShowSubscriptionModal(true) : undefined}
        onEditSubscription={(subId) => setEditingSubscription(subId)}
        client={client}
        multiAccountMode={multiAccountEnabled && accountClients.length > 1}
      />
      </div>
  );
  // kitomail (r6p, 20.12.2026): on the phone the drawer is built like Mail's - the same head
  // (logo, X; under the logo the app's name as the old head had it - only Mail shows the user's name, r6q) with + for a new event or task beside the X (variant B), the
  // calendar's own content under it, and the build in the foot. data-kito-drawer gives it Mail's
  // look in kitomail.css; what the content does stays Bulwark's.
  if (kitoDrawer) {
    return (
      <div data-kito-drawer="" className="flex flex-col h-full min-h-0">
        <KitoDrawerHead
          login={tasksSurface ? appName : t("title")}
          onClose={closeNarrowSidebar}
          onCreate={createFromSidebar}
          createLabel={createLabel}
        />
        {body}
        <KitoDrawerFoot onOpenAbout={() => { setNarrowSidebarOpen(false); router.push(buildSettingsPath('about')); }} />
      </div>
    );
  }
  return (
    <>
      <CalendarSidebarHeader
        onCreateEvent={createFromSidebar}
        createLabel={createLabel}
        tourTarget={!isNarrow}
        title={tasksSurface ? appName : undefined}
        onClose={isNarrow ? closeNarrowSidebar : undefined}
      />
      {body}
      {placeMenu.menu}
    </>
  );
}
