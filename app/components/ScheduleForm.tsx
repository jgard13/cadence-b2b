import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import type { B2BCompany } from "../services/shopifyB2B.server";

export type FrequencyValue = "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "CUSTOM_DAYS";
export type ExecutionModeValue = "SEND_INVOICE" | "DRAFT_ONLY";
export type ScheduleStatusValue = "ACTIVE" | "PAUSED" | "OVERDUE_HOLD";

export interface ScheduleLineItemFormValue {
  variantId: string;
  productTitle: string;
  variantTitle: string | null;
  quantity: number;
}

export interface ScheduleFormInitialValues {
  name: string;
  companyId: string;
  companyName: string;
  companyLocationId: string;
  companyLocationName: string;
  companyContactId: string;
  frequency: FrequencyValue;
  intervalDays: string;
  executionMode: ExecutionModeValue;
  nextRunDate: string;
  pauseOnOverdue: boolean;
  poNumberPrefix: string;
  note: string;
  status: ScheduleStatusValue;
  lineItems: ScheduleLineItemFormValue[];
}

export interface PlanLimitContext {
  planName: string;
  activeSchedulesCount: number;
  maxActiveSchedules: number | null;
  appHandle: string;
  storeHandle: string;
  pricingUrl: string;
  canSetActive: boolean;
}

export interface ScheduleFormErrors {
  form?: string;
  name?: string;
  companyId?: string;
  companyLocationId?: string;
  companyContactId?: string;
  executionMode?: string;
  lineItems?: string;
  intervalDays?: string;
  nextRunDate?: string;
}

function extractNumericGid(gid: string): string | null {
  if (!gid) {
    return null;
  }
  const parts = gid.split("/");
  const last = parts[parts.length - 1];
  return last && /^\d+$/.test(last) ? last : null;
}

function pickDefaultContactId(
  company: B2BCompany | null,
  locationId: string,
): string {
  if (!company) {
    return "";
  }

  if (locationId) {
    const locationContacts = company.contacts.filter((contact) =>
      contact.locationIds.includes(locationId),
    );
    const mainAtLocation = locationContacts.find(
      (contact) =>
        contact.isMainContact || contact.id === company.mainContactId,
    );
    if (mainAtLocation) {
      return mainAtLocation.id;
    }
    if (locationContacts[0]) {
      return locationContacts[0].id;
    }
  }

  if (company.mainContactId) {
    return company.mainContactId;
  }

  return company.contacts[0]?.id ?? "";
}

interface ScheduleFormProps {
  mode: "create" | "edit";
  companies: B2BCompany[];
  companiesLoadError?: string | null;
  initialValues: ScheduleFormInitialValues;
  planContext: PlanLimitContext;
  serverErrors?: ScheduleFormErrors;
  isSubmitting: boolean;
  onSubmitValues: (payload: {
    name: string;
    companyId: string;
    companyName: string;
    companyLocationId: string;
    companyLocationName: string;
    companyContactId: string;
    frequency: FrequencyValue;
    intervalDays: string;
    executionMode: ExecutionModeValue;
    nextRunDate: string;
    pauseOnOverdue: boolean;
    poNumberPrefix: string;
    note: string;
    status: ScheduleStatusValue;
    lineItems: ScheduleLineItemFormValue[];
  }) => void;
}

export function ScheduleForm({
  mode,
  companies,
  companiesLoadError,
  initialValues,
  planContext,
  serverErrors,
  isSubmitting,
  onSubmitValues,
}: ScheduleFormProps) {
  const shopify = useAppBridge();
  const navigate = useNavigate();

  const [name, setName] = useState(initialValues.name);
  const [companyId, setCompanyId] = useState(initialValues.companyId);
  const [companyName, setCompanyName] = useState(initialValues.companyName);
  const [companyLocationId, setCompanyLocationId] = useState(
    initialValues.companyLocationId,
  );
  const [companyLocationName, setCompanyLocationName] = useState(
    initialValues.companyLocationName,
  );
  const [companyContactId, setCompanyContactId] = useState(
    initialValues.companyContactId,
  );
  const [frequency, setFrequency] = useState<FrequencyValue>(
    initialValues.frequency,
  );
  const [intervalDays, setIntervalDays] = useState(initialValues.intervalDays);
  const [executionMode, setExecutionMode] = useState<ExecutionModeValue>(
    initialValues.executionMode,
  );
  const [nextRunDate, setNextRunDate] = useState(initialValues.nextRunDate);
  const [pauseOnOverdue, setPauseOnOverdue] = useState(
    initialValues.pauseOnOverdue,
  );
  const [poNumberPrefix, setPoNumberPrefix] = useState(
    initialValues.poNumberPrefix,
  );
  const [note, setNote] = useState(initialValues.note);
  const [status, setStatus] = useState<ScheduleStatusValue>(
    !planContext.canSetActive && initialValues.status === "ACTIVE"
      ? "PAUSED"
      : initialValues.status,
  );
  const [lineItems, setLineItems] = useState<ScheduleLineItemFormValue[]>(
    initialValues.lineItems,
  );
  const [clientErrors, setClientErrors] = useState<ScheduleFormErrors>({});

  useEffect(() => {
    setName(initialValues.name);
    setCompanyId(initialValues.companyId);
    setCompanyName(initialValues.companyName);
    setCompanyLocationId(initialValues.companyLocationId);
    setCompanyLocationName(initialValues.companyLocationName);
    setCompanyContactId(initialValues.companyContactId);
    setFrequency(initialValues.frequency);
    setIntervalDays(initialValues.intervalDays);
    setExecutionMode(initialValues.executionMode);
    setNextRunDate(initialValues.nextRunDate);
    setPauseOnOverdue(initialValues.pauseOnOverdue);
    setPoNumberPrefix(initialValues.poNumberPrefix);
    setNote(initialValues.note);
    setStatus(
      !planContext.canSetActive && initialValues.status === "ACTIVE"
        ? "PAUSED"
        : initialValues.status,
    );
    setLineItems(initialValues.lineItems);
    setClientErrors({});
  }, [
    initialValues.name,
    initialValues.companyId,
    initialValues.companyName,
    initialValues.companyLocationId,
    initialValues.companyLocationName,
    initialValues.companyContactId,
    initialValues.frequency,
    initialValues.intervalDays,
    initialValues.executionMode,
    initialValues.nextRunDate,
    initialValues.pauseOnOverdue,
    initialValues.poNumberPrefix,
    initialValues.note,
    initialValues.status,
    initialValues.lineItems,
    planContext.canSetActive,
  ]);

  const errors: ScheduleFormErrors = {
    ...serverErrors,
    ...clientErrors,
  };

  const companyOptions = useMemo(() => {
    const list = [...companies];
    if (
      initialValues.companyId &&
      !list.some((c) => c.id === initialValues.companyId)
    ) {
      list.unshift({
        id: initialValues.companyId,
        name: initialValues.companyName || initialValues.companyId,
        mainContactId: initialValues.companyContactId || null,
        locations: initialValues.companyLocationId
          ? [
              {
                id: initialValues.companyLocationId,
                name:
                  initialValues.companyLocationName ||
                  initialValues.companyLocationId,
                paymentTermsName: null,
              },
            ]
          : [],
        contacts: initialValues.companyContactId
          ? [
              {
                id: initialValues.companyContactId,
                isMainContact: true,
                displayName: initialValues.companyContactId,
                email: null,
                locationIds: [],
              },
            ]
          : [],
      });
    }
    return list;
  }, [companies, initialValues]);

  const selectedCompany = useMemo(
    () => companyOptions.find((c) => c.id === companyId) ?? null,
    [companyOptions, companyId],
  );

  const locationOptions = useMemo(() => {
    const locs = selectedCompany ? [...selectedCompany.locations] : [];
    if (
      companyId === initialValues.companyId &&
      initialValues.companyLocationId &&
      !locs.some((l) => l.id === initialValues.companyLocationId)
    ) {
      locs.unshift({
        id: initialValues.companyLocationId,
        name:
          initialValues.companyLocationName || initialValues.companyLocationId,
        paymentTermsName: null,
      });
    }
    return locs;
  }, [selectedCompany, companyId, initialValues]);

  const selectedLocation = useMemo(
    () => locationOptions.find((l) => l.id === companyLocationId) ?? null,
    [locationOptions, companyLocationId],
  );

  const contactOptions = useMemo(() => {
    const contacts = selectedCompany ? [...selectedCompany.contacts] : [];
    if (
      companyId === initialValues.companyId &&
      initialValues.companyContactId &&
      !contacts.some((c) => c.id === initialValues.companyContactId)
    ) {
      contacts.unshift({
        id: initialValues.companyContactId,
        isMainContact: false,
        displayName: initialValues.companyContactId,
        email: null,
        locationIds: [],
      });
    }
    return contacts;
  }, [selectedCompany, companyId, initialValues]);

  // Auto-select a valid contact if a company with contacts is loaded (e.g. editing an older schedule with no saved contact).
  useEffect(() => {
    if (!companyId || contactOptions.length === 0) {
      return;
    }
    const isCurrentValid = contactOptions.some(
      (contact) => contact.id === companyContactId,
    );
    if (!companyContactId || !isCurrentValid) {
      const autoContactId =
        pickDefaultContactId(selectedCompany, companyLocationId) ||
        contactOptions[0]?.id ||
        "";
      if (autoContactId) {
        setCompanyContactId(autoContactId);
      }
    }
  }, [
    companyId,
    companyLocationId,
    companyContactId,
    selectedCompany,
    contactOptions,
  ]);

  const handleCompanyChange = (newCompanyId: string) => {
    setCompanyId(newCompanyId);
    setClientErrors((prev) => ({
      ...prev,
      companyId: undefined,
      companyLocationId: undefined,
      companyContactId: undefined,
    }));

    const company = companyOptions.find((c) => c.id === newCompanyId) ?? null;
    if (!company) {
      setCompanyName("");
      setCompanyLocationId("");
      setCompanyLocationName("");
      setCompanyContactId("");
      return;
    }

    setCompanyName(company.name);

    const firstLocation = company.locations[0] ?? null;
    const firstLocationId = firstLocation?.id ?? "";
    setCompanyLocationId(firstLocationId);
    setCompanyLocationName(firstLocation?.name ?? "");

    setCompanyContactId(pickDefaultContactId(company, firstLocationId));
  };

  const handleLocationChange = (newLocationId: string) => {
    setCompanyLocationId(newLocationId);
    setClientErrors((prev) => ({
      ...prev,
      companyLocationId: undefined,
      companyContactId: undefined,
    }));
    const loc = locationOptions.find((l) => l.id === newLocationId);
    setCompanyLocationName(loc?.name ?? "");

    if (selectedCompany && selectedCompany.contacts.length > 0) {
      const currentContact = selectedCompany.contacts.find(
        (c) => c.id === companyContactId,
      );
      const currentMatchesLocation = Boolean(
        newLocationId && currentContact?.locationIds.includes(newLocationId),
      );
      if (!currentMatchesLocation) {
        const nextContactId = pickDefaultContactId(
          selectedCompany,
          newLocationId,
        );
        if (nextContactId) {
          setCompanyContactId(nextContactId);
        }
      }
    }
  };

  const handlePickProducts = async () => {
    const selected = await shopify.resourcePicker({
      type: "product",
      multiple: true,
    });

    if (!selected || selected.length === 0) {
      return;
    }

    setLineItems((prev) => {
      const byVariantId = new Map<string, ScheduleLineItemFormValue>();
      for (const item of prev) {
        byVariantId.set(item.variantId, item);
      }

      for (const product of selected) {
        const variants = product.variants ?? [];
        for (const variant of variants) {
          if (!variant.id) {
            continue;
          }
          const existing = byVariantId.get(variant.id);
          const rawVariantTitle =
            variant.title && variant.title !== "Default Title"
              ? variant.title
              : null;

          if (existing) {
            byVariantId.set(variant.id, {
              ...existing,
              productTitle: product.title || existing.productTitle,
              variantTitle: rawVariantTitle,
            });
          } else {
            byVariantId.set(variant.id, {
              variantId: variant.id,
              productTitle: product.title || "Product",
              variantTitle: rawVariantTitle,
              quantity: 1,
            });
          }
        }
      }

      return Array.from(byVariantId.values());
    });

    setClientErrors((prev) => ({ ...prev, lineItems: undefined }));
  };

  const handleQuantityChange = (variantId: string, rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    const safeQuantity = Number.isNaN(parsed) || parsed < 1 ? 1 : parsed;
    setLineItems((prev) =>
      prev.map((item) =>
        item.variantId === variantId
          ? { ...item, quantity: safeQuantity }
          : item,
      ),
    );
  };

  const handleRemoveLineItem = (variantId: string) => {
    setLineItems((prev) => prev.filter((item) => item.variantId !== variantId));
  };

  const handleSubmit = () => {
    const nextErrors: ScheduleFormErrors = {};

    if (!name.trim()) {
      nextErrors.name = "Enter a schedule name.";
    }
    if (!companyId) {
      nextErrors.companyId = "Select a B2B Company.";
    }
    if (!companyLocationId) {
      nextErrors.companyLocationId = "Select a Company Location.";
    }
    if (companyId && !companyContactId.trim()) {
      nextErrors.companyContactId =
        "Select a Company Contact. Shopify B2B requires at least one contact on this company.";
    }
    if (lineItems.length === 0) {
      nextErrors.lineItems = "Add at least one product variant.";
    }
    if (frequency === "CUSTOM_DAYS") {
      const days = Number.parseInt(intervalDays, 10);
      if (Number.isNaN(days) || days < 1) {
        nextErrors.intervalDays = "Enter a valid interval of at least 1 day.";
      }
    }
    if (!nextRunDate) {
      nextErrors.nextRunDate = "Choose the next scheduled run date.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setClientErrors(nextErrors);
      return;
    }

    setClientErrors({});
    onSubmitValues({
      name: name.trim(),
      companyId,
      companyName: companyName || selectedCompany?.name || companyId,
      companyLocationId,
      companyLocationName:
        companyLocationName || selectedLocation?.name || companyLocationId,
      companyContactId,
      frequency,
      intervalDays,
      executionMode,
      nextRunDate,
      pauseOnOverdue,
      poNumberPrefix: poNumberPrefix.trim(),
      note: note.trim(),
      status,
      lineItems,
    });
  };

  const showPlanLimitBanner =
    !planContext.canSetActive && planContext.maxActiveSchedules !== null;
  const pricingHref = `shopify://admin/charges/${planContext.appHandle}/pricing_plans`;
  const hasNoCompanyContacts = Boolean(companyId) && contactOptions.length === 0;
  const numericCompanyId = extractNumericGid(companyId);
  const companyAdminHref = numericCompanyId
    ? `shopify://admin/companies/${numericCompanyId}`
    : "shopify://admin/companies";

  return (
    <s-stack direction="block" gap="base">
      {companiesLoadError && (
        <s-banner tone="warning" heading="Unable to load B2B Companies">
          <s-paragraph>{companiesLoadError}</s-paragraph>
        </s-banner>
      )}

      {showPlanLimitBanner && (
        <s-banner
          tone="warning"
          heading={`${planContext.planName} plan active schedule limit reached (${planContext.activeSchedulesCount}/${planContext.maxActiveSchedules})`}
        >
          <s-paragraph>
            {`Your current ${planContext.planName} plan supports up to ${planContext.maxActiveSchedules} active recurring ${planContext.maxActiveSchedules === 1 ? "schedule" : "schedules"}. Upgrade in Shopify Managed Pricing to activate more schedules, or save this schedule as Paused.`}
          </s-paragraph>
          <s-button
            slot="secondary-actions"
            variant="secondary"
            href={pricingHref}
            target="_top"
          >
            Upgrade plan
          </s-button>
        </s-banner>
      )}

      {errors.form && (
        <s-banner tone="critical" heading="Could not save schedule">
          <s-paragraph>{errors.form}</s-paragraph>
          {!planContext.canSetActive && (
            <s-button
              slot="secondary-actions"
              variant="secondary"
              href={pricingHref}
              target="_top"
            >
              View pricing plans
            </s-button>
          )}
        </s-banner>
      )}

      <s-section heading="Schedule Details">
        <s-stack direction="block" gap="base">
          <s-text-field
            label="Schedule name"
            name="name"
            placeholder="e.g. Monthly Wholesale Restock"
            value={name}
            required
            error={errors.name}
            onInput={(e) => {
              setName(e.currentTarget.value);
              setClientErrors((prev) => ({ ...prev, name: undefined }));
            }}
          />

          <div className="cadence-form-grid-2">
            <div className="cadence-field">
              <label htmlFor="schedule-companyId" className="cadence-field-label">
                B2B Company
              </label>
              <select
                id="schedule-companyId"
                name="companyId"
                className={`cadence-select${errors.companyId ? " cadence-select-error" : ""}`}
                value={companyId}
                required
                disabled={companyOptions.length === 0}
                aria-invalid={Boolean(errors.companyId)}
                onChange={(e) => handleCompanyChange(e.target.value)}
              >
                <option value="">Select a company</option>
                {companyOptions.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name}
                  </option>
                ))}
              </select>
              {errors.companyId && (
                <span className="cadence-field-error">{errors.companyId}</span>
              )}
            </div>

            <div className="cadence-field">
              <label
                htmlFor="schedule-companyLocationId"
                className="cadence-field-label"
              >
                Company Location
              </label>
              <select
                id="schedule-companyLocationId"
                name="companyLocationId"
                className={`cadence-select${errors.companyLocationId ? " cadence-select-error" : ""}`}
                value={companyLocationId}
                required
                disabled={!companyId || locationOptions.length === 0}
                aria-invalid={Boolean(errors.companyLocationId)}
                onChange={(e) => handleLocationChange(e.target.value)}
              >
                <option value="">Select a location</option>
                {locationOptions.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
              {errors.companyLocationId ? (
                <span className="cadence-field-error">
                  {errors.companyLocationId}
                </span>
              ) : (
                <span className="cadence-field-details">
                  {selectedLocation?.paymentTermsName
                    ? `Location Net Terms: ${selectedLocation.paymentTermsName}`
                    : "B2B Catalog pricing and Net Terms are inherited from this location."}
                </span>
              )}
            </div>
          </div>

          {hasNoCompanyContacts && (
            <s-banner
              tone="warning"
              heading="Company Contact required for recurring draft orders"
            >
              <s-paragraph>
                {`Shopify B2B requires at least one Company Contact on ${selectedCompany?.name || "this company"} to create recurring draft orders. Add a contact in Shopify Admin, then return here or choose another company.`}
              </s-paragraph>
              <s-button
                slot="secondary-actions"
                variant="secondary"
                href={companyAdminHref}
                target="_top"
              >
                Add contact in Shopify Admin
              </s-button>
            </s-banner>
          )}

          {contactOptions.length > 0 && (
            <div className="cadence-field">
              <label
                htmlFor="schedule-companyContactId"
                className="cadence-field-label"
              >
                Company Contact
              </label>
              <select
                id="schedule-companyContactId"
                name="companyContactId"
                className={`cadence-select${errors.companyContactId ? " cadence-select-error" : ""}`}
                value={companyContactId}
                required
                aria-invalid={Boolean(errors.companyContactId)}
                onChange={(e) => {
                  setCompanyContactId(e.target.value);
                  setClientErrors((prev) => ({
                    ...prev,
                    companyContactId: undefined,
                  }));
                }}
              >
                {contactOptions.map((contact) => (
                  <option key={contact.id} value={contact.id}>
                    {`${contact.displayName}${contact.email && contact.email !== contact.displayName ? ` (${contact.email})` : ""}${contact.isMainContact ? " — Main Contact" : ""}`}
                  </option>
                ))}
              </select>
              {errors.companyContactId ? (
                <span className="cadence-field-error">
                  {errors.companyContactId}
                </span>
              ) : (
                <span className="cadence-field-details">
                  Required by Shopify B2B on created draft orders and receives
                  invoices when Send Invoice mode is used.
                </span>
              )}
            </div>
          )}
        </s-stack>
      </s-section>

      <s-section heading="Line Items">
        <s-stack direction="block" gap="base">
          {errors.lineItems && (
            <s-banner tone="critical" heading="Line items required">
              <s-paragraph>{errors.lineItems}</s-paragraph>
            </s-banner>
          )}

          {lineItems.length === 0 ? (
            <s-box
              padding="base"
              borderWidth="base"
              borderRadius="base"
              background="subdued"
            >
              <s-stack direction="block" gap="base">
                <s-stack direction="block" gap="small-200">
                  <s-text type="strong">No products selected yet</s-text>
                  <s-text color="subdued">
                    Use Shopify Resource Picker to select products and variants.
                    B2B Catalog prices for the selected Company Location are
                    applied automatically when Shopify creates the draft order.
                  </s-text>
                </s-stack>
                <div className="cadence-actions-wrap">
                  <s-button
                    type="button"
                    variant="secondary"
                    onClick={() => void handlePickProducts()}
                  >
                    Select products
                  </s-button>
                </div>
              </s-stack>
            </s-box>
          ) : (
            <s-stack direction="block" gap="base">
              <div className="cadence-desktop-table">
                <div className="cadence-table-scroll">
                  <s-table variant="auto">
                    <s-table-header-row>
                      <s-table-header listSlot="primary">Product</s-table-header>
                      <s-table-header>Variant</s-table-header>
                      <s-table-header format="numeric">Quantity</s-table-header>
                      <s-table-header>Remove</s-table-header>
                    </s-table-header-row>
                    <s-table-body>
                      {lineItems.map((item) => (
                        <s-table-row key={item.variantId}>
                          <s-table-cell>
                            <s-text type="strong">{item.productTitle}</s-text>
                          </s-table-cell>
                          <s-table-cell>
                            <s-text color="subdued">
                              {item.variantTitle || "Default"}
                            </s-text>
                          </s-table-cell>
                          <s-table-cell>
                            <s-number-field
                              label="Quantity"
                              labelAccessibilityVisibility="exclusive"
                              inputMode="numeric"
                              min={1}
                              step={1}
                              value={String(item.quantity)}
                              onInput={(e) =>
                                handleQuantityChange(
                                  item.variantId,
                                  e.currentTarget.value,
                                )
                              }
                              onChange={(e) =>
                                handleQuantityChange(
                                  item.variantId,
                                  e.currentTarget.value,
                                )
                              }
                            />
                          </s-table-cell>
                          <s-table-cell>
                            <s-button
                              type="button"
                              variant="tertiary"
                              tone="critical"
                              onClick={() =>
                                handleRemoveLineItem(item.variantId)
                              }
                            >
                              Remove
                            </s-button>
                          </s-table-cell>
                        </s-table-row>
                      ))}
                    </s-table-body>
                  </s-table>
                </div>
              </div>

              <div className="cadence-mobile-cards">
                {lineItems.map((item) => (
                  <div key={item.variantId} className="cadence-mobile-card">
                    <div className="cadence-mobile-card-header">
                      <div className="cadence-mobile-card-title">
                        <s-text type="strong">{item.productTitle}</s-text>
                        <s-text color="subdued">
                          {item.variantTitle || "Default"}
                        </s-text>
                      </div>
                      <s-button
                        type="button"
                        variant="tertiary"
                        tone="critical"
                        onClick={() => handleRemoveLineItem(item.variantId)}
                      >
                        Remove
                      </s-button>
                    </div>
                    <s-number-field
                      label="Quantity"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      value={String(item.quantity)}
                      onInput={(e) =>
                        handleQuantityChange(
                          item.variantId,
                          e.currentTarget.value,
                        )
                      }
                      onChange={(e) =>
                        handleQuantityChange(
                          item.variantId,
                          e.currentTarget.value,
                        )
                      }
                    />
                  </div>
                ))}
              </div>

              <div className="cadence-actions-wrap">
                <s-button
                  type="button"
                  variant="secondary"
                  onClick={() => void handlePickProducts()}
                >
                  Add more products
                </s-button>
              </div>
            </s-stack>
          )}
        </s-stack>
      </s-section>

      <s-section heading="Cadence & Execution">
        <s-stack direction="block" gap="base">
          <div className="cadence-form-grid-2">
            <div className="cadence-field">
              <label htmlFor="schedule-frequency" className="cadence-field-label">
                Frequency
              </label>
              <select
                id="schedule-frequency"
                name="frequency"
                className="cadence-select"
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as FrequencyValue)
                }
              >
                <option value="WEEKLY">Weekly (every 7 days)</option>
                <option value="BIWEEKLY">Biweekly (every 14 days)</option>
                <option value="MONTHLY">Monthly</option>
                <option value="CUSTOM_DAYS">Custom interval (days)</option>
              </select>
            </div>

            <s-date-field
              label="Next run date"
              name="nextRunDate"
              value={nextRunDate}
              required
              error={errors.nextRunDate}
              onChange={(e) => {
                setNextRunDate(e.currentTarget.value);
                setClientErrors((prev) => ({
                  ...prev,
                  nextRunDate: undefined,
                }));
              }}
            />
          </div>

          {frequency === "CUSTOM_DAYS" && (
            <s-number-field
              label="Custom interval (days)"
              name="intervalDays"
              inputMode="numeric"
              min={1}
              step={1}
              value={intervalDays}
              required
              error={errors.intervalDays}
              details="Number of days between recurring order runs."
              onInput={(e) => {
                setIntervalDays(e.currentTarget.value);
                setClientErrors((prev) => ({
                  ...prev,
                  intervalDays: undefined,
                }));
              }}
            />
          )}

          <div className="cadence-form-grid-2">
            <div className="cadence-field">
              <label
                htmlFor="schedule-executionMode"
                className="cadence-field-label"
              >
                Execution mode
              </label>
              <select
                id="schedule-executionMode"
                name="executionMode"
                className={`cadence-select${errors.executionMode ? " cadence-select-error" : ""}`}
                value={executionMode}
                aria-invalid={Boolean(errors.executionMode)}
                onChange={(e) => {
                  setExecutionMode(e.target.value as ExecutionModeValue);
                  setClientErrors((prev) => ({
                    ...prev,
                    executionMode: undefined,
                  }));
                }}
              >
                <option value="SEND_INVOICE">
                  Send Invoice — Create draft order &amp; email Shopify Checkout
                  link
                </option>
                <option value="DRAFT_ONLY">
                  Draft Only — Create B2B draft order for merchant review
                </option>
              </select>
              {errors.executionMode ? (
                <span className="cadence-field-error">
                  {errors.executionMode}
                </span>
              ) : (
                <span className="cadence-field-details">
                  All schedules create Shopify B2B Draft Orders; orders are
                  finalized when the buyer completes Shopify Checkout.
                </span>
              )}
            </div>

            <div className="cadence-field">
              <label htmlFor="schedule-status" className="cadence-field-label">
                Schedule status
              </label>
              <select
                id="schedule-status"
                name="status"
                className="cadence-select"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as ScheduleStatusValue)
                }
              >
                <option value="ACTIVE" disabled={!planContext.canSetActive}>
                  Active
                </option>
                <option value="PAUSED">Paused</option>
                {status === "OVERDUE_HOLD" && (
                  <option value="OVERDUE_HOLD" disabled>
                    Overdue Hold
                  </option>
                )}
              </select>
              <span className="cadence-field-details">
                {!planContext.canSetActive
                  ? `Active limit reached on ${planContext.planName} plan. Save as Paused or upgrade.`
                  : "Active schedules execute automatically on their Next Run Date."}
              </span>
            </div>
          </div>

          <s-switch
            label="Overdue Invoice Hold (pause automatically if location has overdue invoices)"
            name="pauseOnOverdue"
            checked={pauseOnOverdue ? true : undefined}
            details="Before creating a recurring order, CadenceB2B checks the Company Location for overdue Net Terms invoices. If any are overdue, the order is skipped and the schedule switches to Overdue Hold."
            onChange={(e) => setPauseOnOverdue(e.currentTarget.checked)}
          />
        </s-stack>
      </s-section>

      <s-section heading="Order Metadata (Optional)">
        <s-stack direction="block" gap="base">
          <s-text-field
            label="PO number prefix"
            name="poNumberPrefix"
            placeholder="e.g. AUTO-PO"
            value={poNumberPrefix}
            details="When set, generated orders receive a PO number formatted as PREFIX-YYYYMMDD."
            onInput={(e) => setPoNumberPrefix(e.currentTarget.value)}
          />

          <s-text-area
            label="Order note"
            name="note"
            rows={3}
            placeholder="Standing order notes shown on the Shopify draft order..."
            value={note}
            onInput={(e) => setNote(e.currentTarget.value)}
          />
        </s-stack>
      </s-section>

      <div className="cadence-actions-wrap-end">
        <s-button
          type="button"
          variant="secondary"
          disabled={isSubmitting ? true : undefined}
          onClick={() => navigate("/app")}
        >
          Cancel
        </s-button>
        <s-button
          type="button"
          variant="primary"
          loading={isSubmitting ? true : undefined}
          disabled={isSubmitting || hasNoCompanyContacts ? true : undefined}
          onClick={handleSubmit}
        >
          {mode === "create" ? "Create schedule" : "Save changes"}
        </s-button>
      </div>
    </s-stack>
  );
}
