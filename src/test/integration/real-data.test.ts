import { describe, it, expect } from "vitest";
import { transformAndValidateProjectAdminSummaryArray } from "@/models/project";

describe("Real Server Data Integration Test", () => {
  it("should handle actual server response format", () => {
    // This is the actual data format from your server response
    const serverResponse = [
      {
        id: "dao-1753176078838",
        name: "test dao",
        initiatorId: "user-st-daf",
        initiatorName: "Salim Tazi",
        divisionId: "div-dsi",
        directionId: "dir-daf",
        stage: "VALIDATION_SM",
        createdAt: "2025-07-22T09:21:18.838",
        updatedAt: "2025-07-22T09:21:18.838",
        dao: {
          reference: null,
          estimatedBudget: 3333333333,
          expectedLaunchDate: "2025-07-22T23:00:00",
          documentsCount: 0,
        },
        awardedBid: null,
        execution: null,
        projectMasterId: "pm-1753175944506",
      },
      {
        id: "dao-1753180374906",
        name: "test dao 2",
        initiatorId: "user-st-daf",
        initiatorName: "Salim Tazi",
        divisionId: "div-dsi",
        directionId: "dir-daf",
        stage: "VALIDATION_CE",
        createdAt: "2025-07-22T10:32:54.906",
        updatedAt: "2025-07-22T10:32:54.906",
        dao: {
          reference: null,
          estimatedBudget: 2222222222,
          expectedLaunchDate: "2025-07-21T23:00:00",
          documentsCount: 0,
        },
        awardedBid: null,
        execution: null,
        projectMasterId: "pm-1753175944506",
      },
      {
        id: "dao-1753260965516",
        name: "test dao 3",
        initiatorId: "user-st-daf",
        initiatorName: "Salim Tazi",
        divisionId: "div-dsi",
        directionId: "dir-daf",
        stage: "CONTRACTING",
        createdAt: "2025-07-23T08:56:05.516",
        updatedAt: "2025-07-23T08:56:05.516",
        dao: {
          reference: null,
          estimatedBudget: 222222,
          expectedLaunchDate: "2025-07-23T23:00:00",
          documentsCount: 0,
        },
        awardedBid: {
          id: "2",
          companyName: "entr",
        },
        execution: null,
        projectMasterId: "pm-1753175944506",
      },
      {
        id: "dao-1753778251534",
        name: "test dao popup",
        initiatorId: "user-st-daf",
        initiatorName: "Salim Tazi",
        divisionId: "div-dsi",
        directionId: "dir-daf",
        stage: "VALIDATION_SM",
        createdAt: "2025-07-29T08:37:31.534",
        updatedAt: "2025-07-29T08:37:31.534",
        dao: {
          reference: null,
          estimatedBudget: 2323232,
          expectedLaunchDate: "2025-07-30T22:00:00",
          documentsCount: 0,
        },
        awardedBid: null,
        execution: null,
        projectMasterId: "pm-1753175944506",
      },
      {
        id: "dao-1754550632118",
        name: "test dao",
        initiatorId: "user-admin",
        initiatorName: "Admin1",
        divisionId: "div-dsi",
        directionId: "dir-daf",
        stage: "VALIDATION_SM",
        createdAt: "2025-08-07T07:10:32.118",
        updatedAt: "2025-08-07T07:10:32.118",
        dao: {
          reference: null,
          estimatedBudget: 245,
          expectedLaunchDate: "2025-08-13T23:00:00",
          documentsCount: 0,
        },
        awardedBid: null,
        execution: null,
        projectMasterId: "pm-1753175944506",
      },
    ];

    // This should not throw an error and should transform the data correctly
    const result = transformAndValidateProjectAdminSummaryArray(serverResponse);

    expect(result).toHaveLength(5);

    // Check that dates are properly transformed
    expect(result[0].createdAt).toBeInstanceOf(Date);
    expect(result[0].updatedAt).toBeInstanceOf(Date);
    expect(result[0].dao.expectedLaunchDate).toBeInstanceOf(Date);

    // Check that null values are preserved
    expect(result[0].dao.reference).toBeNull();
    expect(result[0].awardedBid).toBeNull();
    expect(result[0].execution).toBeNull();

    // Check that awarded bid is properly handled when present
    expect(result[2].awardedBid).toEqual({
      id: "2",
      companyName: "entr",
    });

    // Verify specific data values
    expect(result[0].id).toBe("dao-1753176078838");
    expect(result[0].name).toBe("test dao");
    expect(result[0].initiatorName).toBe("Salim Tazi");
    expect(result[0].stage).toBe("VALIDATION_SM");
    expect(result[0].dao.estimatedBudget).toBe(3333333333);
    expect(result[0].projectMasterId).toBe("pm-1753175944506");
  });
});
