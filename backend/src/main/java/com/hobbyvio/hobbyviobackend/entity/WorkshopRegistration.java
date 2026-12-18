package com.hobbyvio.hobbyviobackend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "workshop_registrations",
    uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "listing_id"})
)
public class WorkshopRegistration {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "registration_id")
    private Integer registrationId;

    @Column(name = "user_id", nullable = false)
    private Integer userId;

    @Column(name = "listing_id", nullable = false)
    private Integer listingId;

    @Column(name = "registered_at", insertable = false, updatable = false)
    private LocalDateTime registeredAt;

    public WorkshopRegistration() {}

    public WorkshopRegistration(Integer userId, Integer listingId) {
        this.userId = userId;
        this.listingId = listingId;
    }

    public Integer getRegistrationId() { return registrationId; }
    public Integer getUserId() { return userId; }
    public void setUserId(Integer userId) { this.userId = userId; }
    public Integer getListingId() { return listingId; }
    public void setListingId(Integer listingId) { this.listingId = listingId; }
    public LocalDateTime getRegisteredAt() { return registeredAt; }
}