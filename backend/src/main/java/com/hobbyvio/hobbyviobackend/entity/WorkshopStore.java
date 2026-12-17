package com.hobbyvio.hobbyviobackend.entity;

import jakarta.persistence.*;
import lombok.Data;

@Entity
@Table(name = "workshop_stores")
@Data
public class WorkshopStore {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "listing_id")
    private Integer listingId;

    @Column(name = "hobby_id", nullable = false)
    private Integer hobbyId;

    @Column(name = "listing_type", nullable = false)
    private String listingType;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(name = "address_or_location", nullable = false)
    private String addressOrLocation;

    @Column(name = "map_url")
    private String mapUrl;

    @Column(name = "schedule_info", nullable = false)
    private String scheduleInfo;

    @Column(name = "fee_or_contact", nullable = false)
    private String feeOrContact;

    @Column(name = "seats_left")
    private Integer seatsLeft;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;
}